/**
 * PROPÓSITO: Punto de entrada de payments-service: crea la aplicación NestJS y escucha en el puerto 3004
 *   (solo red interna de Docker; el navegador entra por el Gateway en /api/payments/*).
 *   En la Fase 7 se agregan la configuración común (configure-app.ts) y la validación de entorno.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: payments.module.ts.
 * LIBRERÍAS:
 *  - @nestjs/core: NestFactory crea la aplicación.
 *  - reflect-metadata: requerido por los decoradores de NestJS.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { PaymentsModule } from './payments.module';

async function bootstrap() {
  const app = await NestFactory.create(PaymentsModule);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3004), '0.0.0.0');
}

void bootstrap();
