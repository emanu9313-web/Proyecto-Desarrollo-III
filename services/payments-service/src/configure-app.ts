/**
 * PROPÓSITO: Configuración HTTP común de pagos (logger seguro, helmet, CORS, ValidationPipe estricto y
 *   filtro de errores). Separada de main.ts para que las E2E usen exactamente la misma configuración.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts y test/payments.e2e-spec.ts.
 * LIBRERÍAS:
 *  - helmet: cabeceras HTTP de seguridad.
 *  - class-validator (vía ValidationPipe): sus errores se aplanan a { property, constraints } SIN el valor
 *    recibido, para no devolver nunca datos de la tarjeta.
 */
import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import type { ValidationError as ClassValidatorError } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { DomainExceptionFilter } from './infrastructure/http/domain-exception.filter';
import { SafeLogger } from './infrastructure/system/safe-logger';

/** card.number, pse.bankCode…: aplana los errores anidados conservando solo la ruta y las reglas. */
function flatten(errors: ClassValidatorError[], parent = ''): Array<{ property: string; constraints?: Record<string, string> }> {
  return errors.flatMap((error) => {
    const property = parent ? `${parent}.${error.property}` : error.property;
    const own = error.constraints ? [{ property, constraints: error.constraints }] : [];
    return [...own, ...flatten(error.children ?? [], property)];
  });
}

export function configureApp(app: INestApplication): void {
  app.useLogger(new SafeLogger());
  const config = app.get(ConfigService);
  app.use(helmet());
  app.enableCors({ origin: config.getOrThrow<string>('FRONTEND_ORIGIN') });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false }, // nunca adjuntar el valor recibido
    exceptionFactory: (errors) => new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Los datos enviados no son válidos',
      details: flatten(errors),
    }),
  }));
  app.useGlobalFilters(new DomainExceptionFilter());
}
