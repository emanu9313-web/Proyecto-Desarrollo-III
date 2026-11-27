/**
 * PUNTO DE ENTRADA del users-service (servicio de usuarios y autenticación).
 *
 * Crea la aplicación NestJS a partir de AppModule, le aplica la configuración
 * HTTP común (seguridad, CORS, validación, manejo de errores) y la pone a
 * escuchar en el puerto 3001 (o el que indique la variable PORT).
 *
 * Nadie del exterior llama a este servicio directamente: el frontend habla con
 * el API Gateway y es el Gateway quien reenvía las peticiones /api/auth/* aquí.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app); // helmet, CORS, validación de DTOs y filtro de errores
  await app.listen(Number(process.env.PORT ?? 3001), '0.0.0.0');
}

void bootstrap();
