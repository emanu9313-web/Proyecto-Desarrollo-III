/**
 * GUARD DE SEGURIDAD del Gateway.
 *
 * Se ejecuta antes de reenviar cualquier petición /api/auth/*:
 *   - POST /api/auth/login es pública (todavía no hay token).
 *   - Todo lo demás exige "Authorization: Bearer <token>" con un JWT válido
 *     que contenga sub (id del usuario) y role. Si no, responde 401 sin
 *     molestar al microservicio.
 */
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class GatewayAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    // El login es la única ruta que no necesita token.
    const isLogin = request.method === 'POST' && request.path === '/api/auth/login';
    if (isLogin) return true;

    const authorization = request.headers.authorization;
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    try {
      const payload = this.jwt.verify(authorization.slice(7));
      if (!payload.sub || !payload.role) throw new Error('Invalid token');
      request.auth = payload; // queda disponible para el resto de la petición
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
