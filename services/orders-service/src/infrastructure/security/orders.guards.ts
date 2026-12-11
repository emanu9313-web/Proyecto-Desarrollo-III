/**
 * PROPÓSITO: Seguridad de pedidos (sin librería compartida entre servicios):
 *   - JwtAuthGuard: exige un token de users-service (CA-O15 → 401) y deja { sub, role } en la petición.
 *   - @CurrentUser(): entrega ese usuario. Los controladores usan SIEMPRE su sub, nunca un userId que
 *     venga en el body o la URL, así nadie ve ni modifica el carrito o los pedidos de otro (CA-O06).
 *   - InternalKeyGuard: protege /internal/* con X-Internal-Key (CA-O16 → 403).
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: users-service (mismo JWT_SECRET) y payments-service (envía X-Internal-Key).
 * LIBRERÍAS:
 *  - @nestjs/jwt: verifica firma y expiración del token.
 *  - crypto (Node): compara la clave interna en tiempo constante.
 */
import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

export interface AuthUser {
  sub: string;
  role: string;
}

type AuthRequest = Request & { user?: AuthUser };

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

// CONEXIÓN: payments-service → orders-service (/internal/orders/*). Autenticación: cabecera X-Internal-Key,
// igual a INTERNAL_API_KEY en ambos servicios. Si falta o no coincide → 403.
@Injectable()
export class InternalKeyGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(config: ConfigService) {
    this.expected = Buffer.from(config.getOrThrow<string>('INTERNAL_API_KEY'));
  }

  canActivate(context: ExecutionContext): boolean {
    const received = Buffer.from(String(context.switchToHttp().getRequest<Request>().headers['x-internal-key'] ?? ''));
    if (received.length !== this.expected.length || !timingSafeEqual(received, this.expected)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Acceso interno no autorizado' });
    }
    return true;
  }
}
