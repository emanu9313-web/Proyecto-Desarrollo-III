/**
 * PROPÓSITO: Configuración HTTP común de pedidos (helmet, CORS, ValidationPipe estricto y filtro de
 *   errores). Separada de main.ts para que las E2E usen exactamente la misma configuración.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts y test/orders.e2e-spec.ts.
 * LIBRERÍAS:
 *  - helmet: cabeceras HTTP de seguridad.
 */
import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { DomainExceptionFilter } from './infrastructure/http/domain-exception.filter';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  app.use(helmet());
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
}
