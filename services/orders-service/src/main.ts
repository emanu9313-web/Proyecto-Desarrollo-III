/**
 * PUNTO DE ENTRADA del orders-service (puerto 3003).
 *
 * Estado actual (Entrega 1): solo un esqueleto con health check. Aquí se
 * implementarán el carrito, el proceso de compra y el historial de pedidos,
 * que hoy el frontend simula con datos mock.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { OrdersModule } from './orders.module';

async function bootstrap() {
  const app = await NestFactory.create(OrdersModule);
  await app.listen(Number(process.env.PORT ?? 3003), '0.0.0.0');
}

void bootstrap();
