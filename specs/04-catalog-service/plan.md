# Plan técnico: servicio de catálogo

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Estructura (Clean Architecture + hexagonal)

Se construye sobre el esqueleto existente (`src/main.ts`, `src/catalog.module.ts`, `GET /health`). Los nombres siguen las convenciones del repositorio descritas en `docs/baseline.md`.

```
services/catalog-service/
├── Dockerfile · .env.example · package.json · README.md · jest.config.js · nest-cli.json · tsconfig*.json
├── seed-assets/                       # SVG de ejemplo (blanco, negro y rojo)
├── test/catalog.e2e-spec.ts           # CA-C01 a CA-C14
└── src/
    ├── domain/
    │   ├── entities/         product.entity.ts · category.entity.ts · inventory-reservation.entity.ts
    │   ├── value-objects/    money.vo.ts · sku.vo.ts · stock.vo.ts
    │   └── errors/           catalog.errors.ts
    ├── application/
    │   ├── ports/            catalog.ports.ts          # interfaces + tokens Symbol (convención del repo)
    │   ├── use-cases/        un archivo por caso de uso (*.use-case.ts)
    │   └── dto/              entradas y salidas de aplicación
    ├── infrastructure/
    │   ├── http/             catalog.controllers.ts (Products, Categories, Internal, Health) · dto/catalog.dto.ts
    │   │                     domain-exception.filter.ts · imágenes servidas con useStaticAssets
    │   ├── persistence/      schemas/catalog.schemas.ts · mappers/catalog.mappers.ts · mongo-catalog.repositories.ts
    │   ├── storage/          disk-image-storage.ts (incluye detectImageExtension: magic bytes, sin librerías)
    │   ├── security/         catalog.guards.ts (JwtAuthGuard, RolesGuard, @Roles, InternalKeyGuard, @CurrentUser)
    │   ├── system/           system.adapters.ts (UuidIdGenerator, SystemClock)
    │   ├── config/           catalog.config.ts (valida las variables de entorno al arrancar)
    │   └── seed/             seed-catalog.ts · seed-data.ts
    ├── configure-app.ts      # helmet, CORS, ValidationPipe, filtro e imágenes (reutilizable en E2E, como users-service)
    ├── catalog-core.module.ts # raíz de composición: puerto → adaptador (lo usan las pruebas E2E)
    ├── catalog.module.ts     # core + @nestjs/throttler (lo que arranca en producción)
    └── main.ts

> Nota de implementación: Jest no puede cargar `@nestjs/throttler` junto con NestJS 12 (la librería es
> CommonJS y NestJS 12 es ESM). Por eso el límite de peticiones vive en `catalog.module.ts` y las E2E
> cargan `catalog-core.module.ts`, igual que las E2E de users-service, que tampoco incluyen el throttler.
> Además, helmet se configura con `crossOriginResourcePolicy: cross-origin` para que el frontend pueda
> mostrar las imágenes que llegan a través del Gateway.
```

## Puertos

```ts
interface ProductRepository {
  findById(id); findByIds(ids); findBySku(sku);
  search(filters, page): Promise<Page<Product>>;
  save(product);
  adjustStock(productId, delta, opts: { requireActive: boolean }): Promise<boolean>;
}
interface CategoryRepository { findById(id); findBySlug(slug); list(); save(category); }
// El nombre repetido se detecta por slug: "Papelería" y "PAPELERIA" generan el mismo slug.
interface InventoryReservationRepository { findById(reservationId); save(reservation); }
interface ImageStorage { save(file: { buffer, extension: 'png' | 'jpg' | 'webp' }): Promise<string /* URL pública */>; }
// La infraestructura valida tipo (firma real) y tamaño ANTES de llamar al caso de uso.
interface IdGenerator { next(): string }
interface Clock { now(): Date }
```

Tokens: `PRODUCT_REPOSITORY`, `CATEGORY_REPOSITORY`, `RESERVATION_REPOSITORY`, `IMAGE_STORAGE`, `ID_GENERATOR` y `CLOCK`, todos `Symbol` en `catalog.ports.ts`.

## Casos de uso

`ListProducts`, `GetProduct`, `CreateProduct`, `UpdateProduct`, `DeactivateProduct`, `AdjustInventory`, `UploadProductImage`, `ListCategories`, `CreateCategory`, `UpdateCategory`, `GetProductsByIds`, `ReserveInventory`, `ReleaseInventory`.

Se crean con `useFactory` + `inject` (clases TypeScript puras), como `LoginUseCase` en `users-service`.

## Inventario atómico sin transacciones

MongoDB corre en modo standalone, así que el descuento usa una operación atómica por ítem:

```ts
// MongoProductRepository.adjustStock(productId, delta, { requireActive })
findOneAndUpdate(
  { _id: productId, ...(requireActive ? { isActive: true } : {}), stock: { $gte: -delta } },
  { $inc: { stock: delta } },
)
// $gte: -delta exige stock suficiente al restar (delta < 0) y siempre se cumple al sumar.
```

- `requireActive` es `true` al reservar y `false` al ajustar inventario (`STAFF`) o al reponer por compensación.
- **CA-C14 (concurrencia):** dos `findOneAndUpdate` sobre la última unidad no pueden pasar ambos, porque Mongo aplica cada actualización de documento de forma atómica.

## Flujo de reserva y liberación

1. `ReserveInventory(reservationId, items)`:
   1. Si ya existe la reserva y está `RESERVED`, responde éxito sin tocar el stock (CA-C11).
   2. Recorre los ítems y llama `adjustStock(productId, -quantity, { requireActive: true })`.
   3. Si uno falla, **compensa** reponiendo los ítems ya descontados y lanza `InsufficientStockError` o `ProductUnavailableError` con los `productId` afectados (CA-C10, CA-C08).
   4. Solo si todos tuvieron éxito guarda la reserva como `RESERVED`.
2. `ReleaseInventory(reservationId)`: si la reserva está `RESERVED`, repone cada ítem y la marca `RELEASED`; si ya está `RELEASED` o no existe, responde sin cambios (CA-C12).

Limitación aceptada (guía, sección 18): si el proceso se cae entre descontar el stock y guardar la reserva, puede quedar stock descontado sin registro. Queda documentado.

## Imágenes

- Almacenamiento en disco dentro del contenedor, en el volumen `catalog-uploads` (`UPLOADS_DIR=/app/uploads`), con nombre UUID y extensión decidida por la firma real del archivo.
- Firma verificada con una función propia (`image-signature.ts`): PNG `89 50 4E 47`, JPEG `FF D8 FF`, WebP `RIFF....WEBP`.
- Tamaño máximo `MAX_IMAGE_MB` (2). La recepción usa `FileInterceptor` de `@nestjs/platform-express` (multer).
- Se sirven en `/catalog/uploads/<archivo>` con `app.useStaticAssets`, y el producto guarda `UPLOADS_PUBLIC_PATH/<archivo>` (`/api/catalog/uploads/<archivo>`).

## Configuración

Variables (con `.env.example` propio del servicio): `PORT=3002`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET` (igual al de `users-service`), `INTERNAL_API_KEY`, `UPLOADS_DIR`, `UPLOADS_PUBLIC_PATH`, `MAX_IMAGE_MB`, `FRONTEND_ORIGIN`. Se validan al arrancar.

## Dependencias nuevas del paquete

`@nestjs/config`, `@nestjs/jwt`, `@nestjs/mongoose`, `mongoose`, `@nestjs/throttler`, `class-validator`, `class-transformer`, `helmet`; en desarrollo `@nestjs/testing`, `jest`, `ts-jest`, `supertest`, `mongodb-memory-server` y sus tipos. Las mismas versiones que `users-service`.

## Verificación

1. Fase 2: dominio y casos de uso con TDD y repositorios en memoria. No se avanza a la Fase 3 hasta que estén en verde.
2. Fase 3: infraestructura y E2E CA-C01 a CA-C14 con `mongodb-memory-server`.
3. Regression gate de la guía al cierre de cada fase.

Este documento no autoriza implementar hasta que la especificación quede aprobada.
