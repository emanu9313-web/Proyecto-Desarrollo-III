/**
 * PROPÓSITO: Guard del Gateway: exige un JWT válido (con sub y role) en todo /api/*, salvo la lista blanca de
 *   routes.config.ts (GW-08): POST /api/auth/login y GET /api/catalog/uploads/*. Si falta o es inválido
 *   responde 401 SIN llamar al microservicio. (GET /health no pasa por este guard.)
 * CAPA: Frameworks & Drivers (seguridad del Gateway).
 * SE CONECTA CON: users-service (firma los tokens con el mismo JWT_SECRET) y los controladores de proxy.
 * LIBRERÍAS:
 *  - @nestjs/jwt: verifica firma y expiración del token.
 */
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isPublicRoute } from './routes.config';

@Injectable()
export class GatewayAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (isPublicRoute(request.method, request.path)) return true;

    const authorization = request.headers.authorization;
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    try {
      const payload = this.jwt.verify(authorization.slice(7));
      if (!payload.sub || !payload.role) throw new Error('Invalid token');
      request.auth = payload;
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
