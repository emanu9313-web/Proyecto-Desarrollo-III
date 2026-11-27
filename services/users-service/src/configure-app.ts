/**
 * CONFIGURACIÓN HTTP COMÚN del users-service.
 *
 * Está separada de main.ts para poder reutilizarla en las pruebas E2E y así
 * probar la aplicación exactamente como corre en producción.
 */
import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AuthExceptionFilter } from './infrastructure/http/auth-exception.filter';

export function configureApp(app: INestApplication): void {
  // Cabeceras HTTP de seguridad (evitan clickjacking, sniffing de contenido, etc.).
  app.use(helmet());
  // Solo el frontend configurado en FRONTEND_ORIGIN puede llamar a la API desde el navegador.
  app.enableCors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000' });
  // Valida automáticamente el cuerpo de cada petición contra su DTO (p. ej. LoginDto):
  //  - whitelist: descarta campos que el DTO no declara.
  //  - forbidNonWhitelisted: además, responde 400 si llegan campos no esperados.
  //  - transform: aplica los @Transform del DTO (p. ej. pasar el correo a minúsculas).
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    // Personaliza la respuesta de error: si el problema es el dominio del correo,
    // devuelve el código INVALID_EMAIL_DOMAIN; en otro caso, VALIDATION_ERROR con detalles.
    exceptionFactory: (errors) => {
      const invalidDomain = errors.some((error) =>
        error.property === 'email' && typeof error.value === 'string' &&
        Boolean(error.constraints?.matches),
      );
      if (invalidDomain) {
        return new BadRequestException({
          statusCode: 400,
          code: 'INVALID_EMAIL_DOMAIN',
          message: 'Solo se permiten correos @correounivalle.edu.co',
        });
      }
      return new BadRequestException({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'El cuerpo de la solicitud no es válido',
        details: errors.map(({ property, constraints }) => ({ property, constraints })),
      });
    },
  }));
  // Traduce los errores de dominio (correo inválido, credenciales inválidas) a respuestas HTTP.
  app.useGlobalFilters(new AuthExceptionFilter());
}
