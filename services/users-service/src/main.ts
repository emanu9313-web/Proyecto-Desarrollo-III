/**
 * PROPÓSITO: Arranca users-service (auth) en el puerto 3001 usando configure-app.
 * CAPA: Frameworks
 * SE CONECTA CON: Usa AppModule y configureApp.
 * LIBRERÍAS: reflect-metadata: Metadatos de decoradores que necesita la inyección de dependencias de NestJS;
 *   @nestjs/core: Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(Number(process.env.PORT ?? 3001), '0.0.0.0');
}

void bootstrap();
