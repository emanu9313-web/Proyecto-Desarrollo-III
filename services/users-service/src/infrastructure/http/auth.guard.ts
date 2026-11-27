/**
 * INFRAESTRUCTURA — Guard de autenticación del users-service.
 *
 * Protege rutas como GET /auth/me: exige la cabecera
 *     Authorization: Bearer <token>
 * verifica el token con el puerto TokenService y, si es válido, guarda su
 * contenido ({ sub, role }) en request.auth para que el controlador lo use.
 */
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { TokenService, TOKEN_SERVICE } from '../../application/ports/auth.ports';
import { Inject } from '@nestjs/common';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(TOKEN_SERVICE) private readonly tokens: TokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    try {
      request.auth = this.tokens.verify(authorization.slice(7));
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
