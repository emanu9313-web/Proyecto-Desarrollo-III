/**
 * PROPÓSITO: Verifica el Bearer JWT y pone el usuario en la petición.
 * CAPA: Interface Adapters
 * SE CONECTA CON: Lo usa AuthController (/auth/me).
 * LIBRERÍAS: @nestjs/common: Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes,
 *   excepciones).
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
