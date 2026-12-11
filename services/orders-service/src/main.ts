/**
 * PROPÓSITO: Punto de entrada de orders-service: crea la aplicación NestJS, aplica la configuración común
 *   y escucha en el puerto 3003 (solo red interna de Docker; el navegador entra por el Gateway en /api/orders/*).
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: orders.module.ts y configure-app.ts.
 * LIBRERÍAS:
 *  - @nestjs/core: NestFactory crea la aplicación.
 *  - reflect-metadata: requerido por los decoradores de NestJS.
 */
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './configure-app';
import { OrdersModule } from './orders.module';

async function bootstrap() {
  const app = await NestFactory.create(OrdersModule);
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '0.0.0.0');
}

void bootstrap();
