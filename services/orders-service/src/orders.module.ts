/**
 * PROPÓSITO: Módulo raíz que arranca en producción: todo pedidos (OrdersCoreModule) más el límite global
 *   de peticiones por cliente.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts y orders-core.module.ts.
 * LIBRERÍAS:
 *  - @nestjs/throttler: máximo 300 peticiones por minuto por cliente.
 */
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { OrdersCoreModule } from './orders-core.module';

@Module({
  imports: [OrdersCoreModule, ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class OrdersModule {}
