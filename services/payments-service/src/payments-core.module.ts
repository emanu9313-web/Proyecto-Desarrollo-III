/**
 * PROPÓSITO: Módulo central de pagos y RAÍZ DE COMPOSICIÓN: aquí cada puerto se conecta con su adaptador:
 *     PAYMENT_REPOSITORY → MongoPaymentRepository     (payments-db)
 *     PAYMENT_PROCESSOR  → SimulatedPaymentProcessor  (pasarela simulada)
 *     ORDERS_GATEWAY     → HttpOrdersGateway          (orders-service por HTTP)
 *     ID_GENERATOR / CLOCK → UuidIdGenerator / SystemClock
 *   Los casos de uso son clases puras creadas con useFactory. Las pruebas E2E reemplazan ORDERS_GATEWAY por
 *   un Pedidos simulado sin tocar nada más. No incluye @nestjs/throttler (Jest no lo soporta con NestJS 12):
 *   el límite de POST /payments lo pone PaymentRateLimitGuard y el global lo agrega PaymentsModule.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: payments.module.ts, test/payments.e2e-spec.ts, MongoDB, users-service (JWT) y orders-service.
 * LIBRERÍAS:
 *  - @nestjs/config: carga y valida las variables de entorno.
 *  - @nestjs/mongoose: conexión a payments-db y registro de la colección.
 *  - @nestjs/jwt: verificación de tokens de users-service.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { CLOCK, ID_GENERATOR, ORDERS_GATEWAY, PAYMENT_PROCESSOR, PAYMENT_REPOSITORY } from './application/ports/payments.ports';
import { GetPaymentMethodsUseCase } from './application/use-cases/get-payment-methods.use-case';
import { GetPaymentUseCase } from './application/use-cases/get-payment.use-case';
import { ListPaymentsByOrderUseCase } from './application/use-cases/list-payments-by-order.use-case';
import { ProcessPaymentUseCase } from './application/use-cases/process-payment.use-case';
import { HttpOrdersGateway, ORDERS_HTTP_OPTIONS } from './infrastructure/clients/http-orders.gateway';
import { validatePaymentsEnv } from './infrastructure/config/payments.config';
import { HealthController, PaymentsController } from './infrastructure/http/payments.controller';
import { MongoPaymentRepository } from './infrastructure/persistence/mongo-payment.repository';
import { PaymentRecord, PaymentSchema } from './infrastructure/persistence/schemas/payment.schema';
import { SIMULATED_LATENCY_MS, SimulatedPaymentProcessor } from './infrastructure/processor/simulated-payment.processor';
import { JwtAuthGuard, PaymentRateLimitGuard } from './infrastructure/security/payments.guards';
import { SystemClock, UuidIdGenerator } from './infrastructure/system/system.adapters';

const useCase = (provide: new (...args: never[]) => unknown, inject: symbol[]) => ({
  provide,
  inject,
  useFactory: (...deps: unknown[]) => new (provide as new (...args: unknown[]) => unknown)(...deps),
});

@Module({
  imports: [
    // Solo el .env del propio servicio: nunca se toma el MONGO_URI de otro servicio por error.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'], validate: validatePaymentsEnv }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGO_URI') }),
    }),
    MongooseModule.forFeature([{ name: PaymentRecord.name, schema: PaymentSchema }]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [PaymentsController, HealthController],
  providers: [
    // ── Adaptadores ──
    MongoPaymentRepository,
    SimulatedPaymentProcessor,
    HttpOrdersGateway,
    UuidIdGenerator,
    SystemClock,
    {
      provide: SIMULATED_LATENCY_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => config.getOrThrow<number>('SIMULATED_LATENCY_MS'),
    },
    {
      // CONEXIÓN: payments-service → orders-service en ORDERS_SERVICE_URL, con X-Internal-Key y timeout.
      provide: ORDERS_HTTP_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseUrl: config.getOrThrow<string>('ORDERS_SERVICE_URL'),
        timeoutMs: config.getOrThrow<number>('ORDERS_TIMEOUT_MS'),
        internalKey: config.getOrThrow<string>('INTERNAL_API_KEY'),
      }),
    },
    // ── Puerto → adaptador ──
    { provide: PAYMENT_REPOSITORY, useExisting: MongoPaymentRepository },
    { provide: PAYMENT_PROCESSOR, useExisting: SimulatedPaymentProcessor },
    { provide: ORDERS_GATEWAY, useExisting: HttpOrdersGateway },
    { provide: ID_GENERATOR, useExisting: UuidIdGenerator },
    { provide: CLOCK, useExisting: SystemClock },
    // ── Casos de uso ──
    useCase(ProcessPaymentUseCase, [PAYMENT_REPOSITORY, PAYMENT_PROCESSOR, ORDERS_GATEWAY, ID_GENERATOR, CLOCK]),
    useCase(GetPaymentUseCase, [PAYMENT_REPOSITORY]),
    useCase(ListPaymentsByOrderUseCase, [PAYMENT_REPOSITORY]),
    useCase(GetPaymentMethodsUseCase, []),
    // ── Seguridad ──
    JwtAuthGuard,
    PaymentRateLimitGuard,
  ],
})
export class PaymentsCoreModule {}
