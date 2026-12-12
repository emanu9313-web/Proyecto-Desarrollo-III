/**
 * PROPÓSITO: Seguridad de pagos (sin librería compartida entre servicios):
 *   - JwtAuthGuard: exige un token de users-service (CA-P14 → 401) y deja { sub, role } en la petición.
 *   - @CurrentUser(): entrega ese usuario; el controlador usa SIEMPRE su sub (nadie paga ni ve pagos ajenos).
 *   - PaymentRateLimitGuard: máximo 10 POST /payments por minuto por IP (CA-P14 → 429). Es un guard propio
 *     y no @nestjs/throttler porque esa librería no carga en Jest con NestJS 12 (ver docs/baseline.md) y
 *     este límite SÍ debe probarse en las E2E.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: users-service (mismo JWT_SECRET) y api-gateway, que envía la IP real en X-Forwarded-For.
 * LIBRERÍAS:
 *  - @nestjs/jwt: verifica firma y expiración del token.
 */
import {
  CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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

export const PAYMENT_RATE_LIMIT = { limit: 10, windowMs: 60_000 };

/** IP del cliente: la primera de X-Forwarded-For (la pone el Gateway) o la de la conexión. */
export function clientIp(request: Request): string {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0])?.trim();
  return first || request.ip || 'unknown';
}

@Injectable()
export class PaymentRateLimitGuard implements CanActivate {
  // IP → instantes (ms) de sus intentos dentro de la ventana actual.
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const ip = clientIp(context.switchToHttp().getRequest<Request>());
    const now = Date.now();
    const recent = (this.hits.get(ip) ?? []).filter((t) => now - t < PAYMENT_RATE_LIMIT.windowMs);
    if (recent.length >= PAYMENT_RATE_LIMIT.limit) {
      this.hits.set(ip, recent);
      throw new HttpException({ code: 'TOO_MANY_REQUESTS', message: 'Demasiados intentos de pago. Espera un minuto e intenta de nuevo' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(now);
    this.hits.set(ip, recent);
    // Limpieza simple para que el mapa no crezca sin control.
    if (this.hits.size > 10_000) {
      for (const [key, times] of this.hits) if (!times.some((t) => now - t < PAYMENT_RATE_LIMIT.windowMs)) this.hits.delete(key);
    }
    return true;
  }
}
