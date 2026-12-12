/**
 * PROPÓSITO: Módulo central de pedidos y RAÍZ DE COMPOSICIÓN: aquí cada puerto se conecta con su adaptador:
 *     CART_REPOSITORY  → MongoCartRepository   (orders-db)
 *     ORDER_REPOSITORY → MongoOrderRepository  (orders-db)
 *     CATALOG_GATEWAY  → HttpCatalogGateway    (catalog-service por HTTP)
 *     ID_GENERATOR / CLOCK → UuidIdGenerator / SystemClock
 *   Los casos de uso son clases puras creadas con useFactory. Las pruebas E2E reemplazan CATALOG_GATEWAY
 *   por un catálogo simulado sin tocar nada más (inversión de dependencias).
 *   No incluye el throttler (lo agrega OrdersModule): Jest no lo soporta con NestJS 12.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: orders.module.ts, test/orders.e2e-spec.ts, MongoDB, users-service (JWT) y catalog-service.
 * LIBRERÍAS:
 *  - @nestjs/config: carga y valida las variables de entorno.
 *  - @nestjs/mongoose: conexión a orders-db y registro de colecciones.
 *  - @nestjs/jwt: verificación de tokens de users-service.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { CART_REPOSITORY, CATALOG_GATEWAY, CLOCK, ID_GENERATOR, ORDER_REPOSITORY } from './application/ports/orders.ports';
import { AddItemToCartUseCase } from './application/use-cases/add-item-to-cart.use-case';
import { CancelOrderUseCase } from './application/use-cases/cancel-order.use-case';
import { CheckoutUseCase } from './application/use-cases/checkout.use-case';
import { ClearCartUseCase } from './application/use-cases/clear-cart.use-case';
import { GetCartUseCase } from './application/use-cases/get-cart.use-case';
import { GetOrderForPaymentUseCase } from './application/use-cases/get-order-for-payment.use-case';
import { GetOrderUseCase } from './application/use-cases/get-order.use-case';
import { ListOrdersUseCase } from './application/use-cases/list-orders.use-case';
import { MarkOrderPaidUseCase } from './application/use-cases/mark-order-paid.use-case';
import { RemoveCartItemUseCase } from './application/use-cases/remove-cart-item.use-case';
import { UpdateCartItemUseCase } from './application/use-cases/update-cart-item.use-case';
import { CATALOG_HTTP_OPTIONS, HttpCatalogGateway } from './infrastructure/clients/http-catalog.gateway';
import { validateOrdersEnv } from './infrastructure/config/orders.config';
import { CartController, HealthController, InternalController, OrdersController } from './infrastructure/http/orders.controllers';
import { MongoCartRepository, MongoOrderRepository } from './infrastructure/persistence/mongo-orders.repositories';
import { CartRecord, CartSchema, OrderRecord, OrderSchema } from './infrastructure/persistence/schemas/orders.schemas';
import { InternalKeyGuard, JwtAuthGuard } from './infrastructure/security/orders.guards';
import { SystemClock, UuidIdGenerator } from './infrastructure/system/system.adapters';

const useCase = (provide: new (...args: never[]) => unknown, inject: symbol[]) => ({
  provide,
  inject,
  useFactory: (...deps: unknown[]) => new (provide as new (...args: unknown[]) => unknown)(...deps),
});

@Module({
  imports: [
    // Solo el .env del propio servicio: nunca se toma el MONGO_URI de otro servicio por error.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'], validate: validateOrdersEnv }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGO_URI') }),
    }),
    MongooseModule.forFeature([
      { name: CartRecord.name, schema: CartSchema },
      { name: OrderRecord.name, schema: OrderSchema },
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  // El orden importa: CartController antes que OrdersController (ver comentario en el controlador).
  controllers: [CartController, OrdersController, InternalController, HealthController],
  providers: [
    // ── Adaptadores ──
    MongoCartRepository,
    MongoOrderRepository,
    HttpCatalogGateway,
    UuidIdGenerator,
    SystemClock,
    {
      // CONEXIÓN: orders-service → catalog-service en CATALOG_SERVICE_URL, con X-Internal-Key y timeout.
      provide: CATALOG_HTTP_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseUrl: config.getOrThrow<string>('CATALOG_SERVICE_URL'),
        timeoutMs: config.getOrThrow<number>('CATALOG_TIMEOUT_MS'),
        internalKey: config.getOrThrow<string>('INTERNAL_API_KEY'),
      }),
    },
    // ── Puerto → adaptador ──
    { provide: CART_REPOSITORY, useExisting: MongoCartRepository },
    { provide: ORDER_REPOSITORY, useExisting: MongoOrderRepository },
    { provide: CATALOG_GATEWAY, useExisting: HttpCatalogGateway },
    { provide: ID_GENERATOR, useExisting: UuidIdGenerator },
    { provide: CLOCK, useExisting: SystemClock },
    // ── Casos de uso ──
    useCase(GetCartUseCase, [CART_REPOSITORY]),
    useCase(AddItemToCartUseCase, [CART_REPOSITORY, CATALOG_GATEWAY, CLOCK]),
    useCase(UpdateCartItemUseCase, [CART_REPOSITORY, CATALOG_GATEWAY, CLOCK]),
    useCase(RemoveCartItemUseCase, [CART_REPOSITORY, CLOCK]),
    useCase(ClearCartUseCase, [CART_REPOSITORY]),
    useCase(CheckoutUseCase, [CART_REPOSITORY, ORDER_REPOSITORY, CATALOG_GATEWAY, ID_GENERATOR, CLOCK]),
    useCase(ListOrdersUseCase, [ORDER_REPOSITORY]),
    useCase(GetOrderUseCase, [ORDER_REPOSITORY]),
    useCase(CancelOrderUseCase, [ORDER_REPOSITORY, CATALOG_GATEWAY, CLOCK]),
    useCase(GetOrderForPaymentUseCase, [ORDER_REPOSITORY]),
    useCase(MarkOrderPaidUseCase, [ORDER_REPOSITORY, CLOCK]),
    // ── Seguridad ──
    JwtAuthGuard,
    InternalKeyGuard,
  ],
})
export class OrdersCoreModule {}
