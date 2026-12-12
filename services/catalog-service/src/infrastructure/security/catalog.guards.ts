/**
 * PROPÓSITO: Seguridad del catálogo (sin librería compartida entre servicios, como pide la guía):
 *   - JwtAuthGuard: exige "Authorization: Bearer <token>" emitido por users-service (CA-C06 → 401).
 *   - RolesGuard + @Roles('STAFF'): solo STAFF administra el catálogo (CA-C03 → 403).
 *   - InternalKeyGuard: protege /internal/* con la cabecera X-Internal-Key (CA-C13 → 403).
 *   - @CurrentUser(): entrega { sub, role } del token al controlador.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON:
 *  - users-service: firma los tokens con el mismo JWT_SECRET que aquí se usa para verificarlos.
 *  - orders-service: envía X-Internal-Key en sus llamadas internas.
 * LIBRERÍAS:
 *  - @nestjs/jwt: verifica la firma y la expiración del JWT.
 *  - @nestjs/core (Reflector): lee los roles puestos con @Roles en cada ruta.
 *  - crypto (Node): compara la clave interna en tiempo constante.
 */
import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

export interface AuthUser {
  sub: string;
  role: string;
}

type AuthRequest = Request & { user?: AuthUser };

const ROLES_KEY = 'catalog:roles';

/** Marca una ruta con los roles que pueden usarla, por ejemplo @Roles('STAFF'). */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** Entrega al controlador el usuario autenticado ({ sub, role }). */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser =>
  ctx.switchToHttp().getRequest<AuthRequest>().user as AuthUser);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Debes iniciar sesión' });
    }
    try {
      const payload = this.jwt.verify<AuthUser>(header.slice(7));
      if (!payload.sub || !payload.role) throw new Error('Token sin sub o role');
      request.user = { sub: payload.sub, role: payload.role };
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Sesión inválida o expirada' });
    }
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const user = context.switchToHttp().getRequest<AuthRequest>().user;
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'No tienes permiso para esta acción' });
    }
    return true;
  }
}

// CONEXIÓN: orders-service → catalog-service (/internal/*). Autenticación: cabecera X-Internal-Key,
// que debe ser igual a INTERNAL_API_KEY en ambos servicios. Si falta o no coincide → 403.
@Injectable()
export class InternalKeyGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(config: ConfigService) {
    this.expected = Buffer.from(config.getOrThrow<string>('INTERNAL_API_KEY'));
  }

  canActivate(context: ExecutionContext): boolean {
    const received = Buffer.from(String(context.switchToHttp().getRequest<Request>().headers['x-internal-key'] ?? ''));
    // timingSafeEqual evita que un atacante adivine la clave midiendo tiempos de respuesta.
    if (received.length !== this.expected.length || !timingSafeEqual(received, this.expected)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Acceso interno no autorizado' });
    }
    return true;
  }
}
