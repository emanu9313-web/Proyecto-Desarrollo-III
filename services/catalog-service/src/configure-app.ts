/**
 * PROPÓSITO: Configuración HTTP común del catálogo. Está separada de main.ts para que las pruebas E2E
 *   usen exactamente la misma configuración que producción (igual que en users-service).
 *   - helmet: cabeceras de seguridad (permitiendo que el frontend cargue las imágenes).
 *   - CORS: solo el origen del frontend.
 *   - ValidationPipe estricto: rechaza campos no permitidos con 400 y detalle.
 *   - Filtro de errores con el formato { statusCode, code, message, details? }.
 *   - Archivos estáticos: sirve las imágenes subidas en /catalog/uploads (sin librerías extra).
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts y test/catalog.e2e-spec.ts.
 * LIBRERÍAS:
 *  - helmet: cabeceras HTTP de seguridad.
 *  - @nestjs/platform-express: useStaticAssets para servir las imágenes.
 */
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { resolve } from 'path';
import { DomainExceptionFilter } from './infrastructure/http/domain-exception.filter';

export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);

  // El navegador pide las imágenes desde el frontend (otro origen) a través del Gateway: por eso la
  // política de recursos debe permitir cross-origin; si no, el <img> se bloquearía.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.enableCors({ origin: config.getOrThrow<string>('FRONTEND_ORIGIN') });

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Los datos enviados no son válidos',
      details: errors.map(({ property, constraints }) => ({ property, constraints })),
    }),
  }));
  app.useGlobalFilters(new DomainExceptionFilter());

  // CONEXIÓN: navegador → Gateway (/api/catalog/uploads/<archivo>, sin JWT) → aquí (/catalog/uploads/<archivo>).
  app.useStaticAssets(resolve(config.getOrThrow<string>('UPLOADS_DIR')), {
    prefix: '/catalog/uploads/',
    index: false,
    dotfiles: 'deny',
  });
}
