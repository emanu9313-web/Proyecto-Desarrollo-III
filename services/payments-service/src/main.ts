/**
 * PROPÓSITO: Punto de entrada de payments-service: crea la aplicación NestJS con el logger seguro desde el
 *   primer mensaje, aplica la configuración común y escucha en el puerto 3004 (solo red interna de Docker;
 *   el navegador entra por el Gateway en /api/payments/*).
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: payments.module.ts, configure-app.ts y safe-logger.ts.
 * LIBRERÍAS:
 *  - @nestjs/core: NestFactory crea la aplicación.
 *  - reflect-metadata: requerido por los decoradores de NestJS.
 */
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './configure-app';
import { SafeLogger } from './infrastructure/system/safe-logger';
import { PaymentsModule } from './payments.module';

async function bootstrap() {
  const app = await NestFactory.create(PaymentsModule, { logger: new SafeLogger() });
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '0.0.0.0');
}

void bootstrap();
