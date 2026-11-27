/**
 * INFRAESTRUCTURA — Adaptador de ENTRADA HTTP de autenticación.
 *
 * Endpoints (el Gateway los expone como /api/auth/...):
 *   POST /auth/login  → inicia sesión y devuelve el JWT.
 *   GET  /auth/me     → devuelve el usuario dueño del token (requiere Bearer token).
 *
 * El controlador no tiene lógica de negocio: traduce HTTP ↔ caso de uso y
 * aplica el límite de intentos fallidos por IP.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { GetCurrentUserUseCase } from '../../application/use-cases/get-current-user.use-case';
import { LoginDto } from './login.dto';
import { AuthGuard } from './auth.guard';
import { LoginAttempts } from '../security/login-attempts';
import { InvalidCredentialsError } from '../../domain/errors/auth.errors';

/** Petición a la que AuthGuard ya le agregó los datos del token en request.auth. */
interface AuthenticatedRequest extends Request {
  auth: { sub: string; role: string };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly login: LoginUseCase,
    private readonly currentUser: GetCurrentUserUseCase,
    private readonly attempts: LoginAttempts,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async signIn(@Body() body: LoginDto, @Req() request: Request) {
    // La IP real del cliente llega en X-Forwarded-For porque la petición pasa por el Gateway.
    const forwardedFor = request.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor?.split(',')[0])?.trim() || request.ip || 'unknown';
    this.attempts.assertAllowed(ip); // responde 429 si esta IP ya falló 5 veces en el último minuto
    try {
      return await this.login.execute(body);
    } catch (error) {
      // Solo los intentos con credenciales erradas cuentan para el bloqueo.
      if (error instanceof InvalidCredentialsError) this.attempts.recordFailure(ip);
      throw error;
    }
  }

  @Get('me')
  @UseGuards(AuthGuard) // exige un JWT válido; si no, responde 401
  me(@Req() request: AuthenticatedRequest) {
    return this.currentUser.execute(request.auth.sub);
  }
}
