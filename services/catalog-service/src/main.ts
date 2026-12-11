/**
 * PROPÓSITO: Punto de entrada del catalog-service. Crea la aplicación NestJS sobre Express, le aplica la
 *   configuración común (seguridad, validación, errores, imágenes) y escucha en el puerto 3002.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: catalog.module.ts y configure-app.ts. En Docker solo es visible dentro de la red
 *   interna (expose 3002); el navegador llega a él a través del API Gateway (/api/catalog/*).
 * LIBRERÍAS:
 *  - @nestjs/core: NestFactory crea la aplicación.
 *  - @nestjs/platform-express: NestExpressApplication habilita useStaticAssets.
 *  - reflect-metadata: requerido por los decoradores de NestJS.
 */
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CatalogModule } from './catalog.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(CatalogModule);
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '0.0.0.0');
}

void bootstrap();
