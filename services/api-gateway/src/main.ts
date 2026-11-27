/**
 * PUNTO DE ENTRADA del API Gateway.
 *
 * El Gateway es la ÚNICA puerta de entrada al backend: el frontend nunca llama
 * directamente a los microservicios. Escucha en el puerto 8080 y reenvía cada
 * petición al servicio responsable (por ahora solo /api/auth/* → users-service).
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet()); // cabeceras HTTP de seguridad
  // Solo el frontend (FRONTEND_ORIGIN) puede llamar al Gateway desde el navegador.
  app.enableCors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000' });
  await app.listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
}

void bootstrap();
