/**
 * PROPÓSITO: Módulo central del catálogo y RAÍZ DE COMPOSICIÓN de la arquitectura hexagonal: aquí, y solo
 *   aquí, cada puerto se conecta con su adaptador real:
 *     PRODUCT_REPOSITORY     → MongoProductRepository     (catalog-db)
 *     CATEGORY_REPOSITORY    → MongoCategoryRepository    (catalog-db)
 *     RESERVATION_REPOSITORY → MongoReservationRepository (catalog-db)
 *     IMAGE_STORAGE          → DiskImageStorage           (volumen catalog-uploads)
 *     ID_GENERATOR / CLOCK   → UuidIdGenerator / SystemClock
 *   Los casos de uso son clases puras: se crean con useFactory recibiendo esos puertos.
 *   Cambiar Mongo o el disco por otra tecnología = cambiar una línea aquí (Open/Closed).
 *   No incluye el límite de peticiones (lo agrega CatalogModule), para que las pruebas E2E puedan
 *   cargarlo: Jest no soporta @nestjs/throttler junto con NestJS 12 (mismo caso que users-service).
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: catalog.module.ts y test/catalog.e2e-spec.ts, MongoDB (MONGO_URI) y users-service (mismo JWT_SECRET).
 * LIBRERÍAS:
 *  - @nestjs/config: carga y valida las variables de entorno al arrancar.
 *  - @nestjs/mongoose: conexión a catalog-db y registro de las colecciones.
 *  - @nestjs/jwt: verificación de los tokens emitidos por users-service.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import {
  CATEGORY_REPOSITORY, CLOCK, ID_GENERATOR, IMAGE_STORAGE, PRODUCT_REPOSITORY, RESERVATION_REPOSITORY,
  type CategoryRepository, type Clock, type IdGenerator, type ImageStorage, type InventoryReservationRepository, type ProductRepository,
} from './application/ports/catalog.ports';
import { AdjustInventoryUseCase } from './application/use-cases/adjust-inventory.use-case';
import { CreateCategoryUseCase } from './application/use-cases/create-category.use-case';
import { CreateProductUseCase } from './application/use-cases/create-product.use-case';
import { DeactivateProductUseCase } from './application/use-cases/deactivate-product.use-case';
import { GetProductUseCase } from './application/use-cases/get-product.use-case';
import { GetProductsByIdsUseCase } from './application/use-cases/get-products-by-ids.use-case';
import { ListCategoriesUseCase } from './application/use-cases/list-categories.use-case';
import { ListProductsUseCase } from './application/use-cases/list-products.use-case';
import { ReleaseInventoryUseCase } from './application/use-cases/release-inventory.use-case';
import { ReserveInventoryUseCase } from './application/use-cases/reserve-inventory.use-case';
import { UpdateCategoryUseCase } from './application/use-cases/update-category.use-case';
import { UpdateProductUseCase } from './application/use-cases/update-product.use-case';
import { UploadProductImageUseCase } from './application/use-cases/upload-product-image.use-case';
import { validateCatalogEnv } from './infrastructure/config/catalog.config';
import {
  CategoriesController, HealthController, InternalController, ProductsController,
} from './infrastructure/http/catalog.controllers';
import {
  MongoCategoryRepository, MongoProductRepository, MongoReservationRepository,
} from './infrastructure/persistence/mongo-catalog.repositories';
import {
  CategoryRecord, CategorySchema, ProductRecord, ProductSchema, ReservationRecord, ReservationSchema,
} from './infrastructure/persistence/schemas/catalog.schemas';
import { InternalKeyGuard, JwtAuthGuard, RolesGuard } from './infrastructure/security/catalog.guards';
import { SeedCatalog } from './infrastructure/seed/seed-catalog';
import { DiskImageStorage } from './infrastructure/storage/disk-image-storage';
import { SystemClock, UuidIdGenerator } from './infrastructure/system/system.adapters';

// Atajo para registrar un caso de uso: qué clase crear y qué puertos recibe, en orden.
const useCase = (provide: new (...args: never[]) => unknown, inject: symbol[]) => ({
  provide,
  inject,
  useFactory: (...deps: unknown[]) => new (provide as new (...args: unknown[]) => unknown)(...deps),
});

@Module({
  imports: [
    // Solo el .env del propio servicio: así catálogo nunca toma por error el MONGO_URI de otro servicio.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'], validate: validateCatalogEnv }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGO_URI') }),
    }),
    MongooseModule.forFeature([
      { name: ProductRecord.name, schema: ProductSchema },
      { name: CategoryRecord.name, schema: CategorySchema },
      { name: ReservationRecord.name, schema: ReservationSchema },
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [ProductsController, CategoriesController, InternalController, HealthController],
  providers: [
    // ── Adaptadores (infraestructura) ──
    MongoProductRepository,
    MongoCategoryRepository,
    MongoReservationRepository,
    DiskImageStorage,
    UuidIdGenerator,
    SystemClock,
    // ── Puerto → adaptador ──
    { provide: PRODUCT_REPOSITORY, useExisting: MongoProductRepository },
    { provide: CATEGORY_REPOSITORY, useExisting: MongoCategoryRepository },
    { provide: RESERVATION_REPOSITORY, useExisting: MongoReservationRepository },
    { provide: IMAGE_STORAGE, useExisting: DiskImageStorage },
    { provide: ID_GENERATOR, useExisting: UuidIdGenerator },
    { provide: CLOCK, useExisting: SystemClock },
    // ── Casos de uso (aplicación) ──
    useCase(ListProductsUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY]),
    useCase(GetProductUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY]),
    useCase(CreateProductUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY, ID_GENERATOR, CLOCK]),
    useCase(UpdateProductUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY, CLOCK]),
    useCase(DeactivateProductUseCase, [PRODUCT_REPOSITORY, CLOCK]),
    useCase(AdjustInventoryUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY]),
    useCase(UploadProductImageUseCase, [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY, IMAGE_STORAGE, CLOCK]),
    useCase(ListCategoriesUseCase, [CATEGORY_REPOSITORY]),
    useCase(CreateCategoryUseCase, [CATEGORY_REPOSITORY, ID_GENERATOR]),
    useCase(UpdateCategoryUseCase, [CATEGORY_REPOSITORY]),
    useCase(GetProductsByIdsUseCase, [PRODUCT_REPOSITORY]),
    useCase(ReserveInventoryUseCase, [PRODUCT_REPOSITORY, RESERVATION_REPOSITORY, CLOCK]),
    useCase(ReleaseInventoryUseCase, [PRODUCT_REPOSITORY, RESERVATION_REPOSITORY]),
    // ── Seguridad y datos de desarrollo ──
    JwtAuthGuard,
    RolesGuard,
    InternalKeyGuard,
    SeedCatalog,
  ],
})
export class CatalogCoreModule {}

// Referencias de tipo para que el lector vea qué puertos se inyectan (no afectan la ejecución).
export type CatalogPorts = [ProductRepository, CategoryRepository, InventoryReservationRepository, ImageStorage, IdGenerator, Clock];
