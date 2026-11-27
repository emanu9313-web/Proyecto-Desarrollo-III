/**
 * PUNTO DE ENTRADA del catalog-service (puerto 3002).
 *
 * Estado actual (Entrega 1): solo un esqueleto con health check. En esta
 * entrega el catálogo del frontend usa datos mock; aquí se implementará la
 * gestión real de productos, categorías, imágenes e inventario.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { CatalogModule } from './catalog.module';

async function bootstrap() {
  const app = await NestFactory.create(CatalogModule);
  await app.listen(Number(process.env.PORT ?? 3002), '0.0.0.0');
}

void bootstrap();
