/**
 * PROPÓSITO: Arranca el Gateway en el puerto 8080 con helmet y CORS para el frontend (las rutas /api/* las
 *   declaran los controladores).
 * CAPA: Frameworks
 * SE CONECTA CON: Usa AppModule.
 * LIBRERÍAS: reflect-metadata: Metadatos de decoradores que necesita la inyección de dependencias de NestJS;
 *   @nestjs/core: Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias; helmet:
 *   Cabeceras HTTP de seguridad.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.enableCors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000' });
  await app.listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
}

void bootstrap();
