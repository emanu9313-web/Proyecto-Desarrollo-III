/**
 * PROPÓSITO: Módulo raíz que arranca en producción: todo pagos (PaymentsCoreModule) más el límite global de
 *   peticiones por cliente. El límite más estricto de POST /payments (10/min por IP) lo pone
 *   PaymentRateLimitGuard dentro del core.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts y payments-core.module.ts.
 * LIBRERÍAS:
 *  - @nestjs/throttler: máximo 300 peticiones por minuto por cliente.
 */
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PaymentsCoreModule } from './payments-core.module';

@Module({
  imports: [PaymentsCoreModule, ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class PaymentsModule {}
