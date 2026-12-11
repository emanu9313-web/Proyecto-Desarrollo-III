# Plan técnico: servicio de pedidos

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Estructura (Clean Architecture + hexagonal)

Se construye sobre el esqueleto existente (`src/main.ts`, `src/orders.module.ts`, `GET /health`).

```
services/orders-service/
├── Dockerfile · .env.example · package.json · README.md · jest.config.js · nest-cli.json · tsconfig*.json
├── test/orders.e2e-spec.ts              # CA-O01 a CA-O18, con catálogo simulado
└── src/
    ├── domain/
    │   ├── entities/         cart.entity.ts · cart-item.entity.ts · order.entity.ts
    │   ├── value-objects/    money.vo.ts · order-status.vo.ts · order-number.vo.ts
    │   └── errors/           orders.errors.ts
    ├── application/
    │   ├── ports/            orders.ports.ts      # CartRepository, OrderRepository, CatalogGateway, IdGenerator, Clock + tokens
    │   ├── use-cases/        un archivo por caso de uso
    │   └── dto/
    ├── infrastructure/
    │   ├── http/             cart.controller.ts · orders.controller.ts · internal.controller.ts · dto/ · domain-exception.filter.ts
    │   ├── persistence/      schemas/ · mongo-cart.repository.ts · mongo-order.repository.ts · mappers/
    │   ├── clients/          http-catalog.gateway.ts
    │   ├── security/         jwt-auth.guard.ts · current-user.decorator.ts · internal-key.guard.ts
    │   └── system/           uuid-id-generator.ts · system-clock.ts
    ├── configure-app.ts
    ├── orders.module.ts
    └── main.ts
```

## Puertos

```ts
interface CartRepository { findByUserId(userId); save(cart); delete(userId); }
interface OrderRepository { save(order); findById(id); findByIdAndUser(id, userId); listByUser(userId, page); }
interface CatalogGateway {
  getProductsByIds(ids: string[]): Promise<CatalogProduct[]>;
  reserve(reservationId: string, items: { productId: string; quantity: number }[]): Promise<void>;
  release(reservationId: string): Promise<void>;
}
interface IdGenerator { next(): string; orderNumber(): string }
interface Clock { now(): Date }
```

## Casos de uso

`GetCart`, `AddItemToCart`, `UpdateCartItem`, `RemoveCartItem`, `ClearCart`, `Checkout`, `ListOrders`, `GetOrder`, `CancelOrder`, `GetOrderForPayment` (interno) y `MarkOrderPaid` (interno).

## Flujo de checkout (saga con compensación)

1. Cargar el carrito del usuario; si está vacío → `EmptyCartError`.
2. `catalogGateway.getProductsByIds(...)`: recalcular precios y verificar `isActive` y stock.
3. Generar el `orderId` (UUID) y usarlo como `reservationId`.
4. `catalogGateway.reserve(orderId, items)`. Si falla por stock → `InsufficientStockError`; por red → `CatalogUnavailableError`.
5. Crear el `Order` (`PENDING_PAYMENT`) y guardarlo. Si el guardado falla → `catalogGateway.release(orderId)` (compensación) y relanzar el error.
6. Vaciar el carrito.
7. Devolver el pedido.

Como `reserve` y `release` son idempotentes por `reservationId`, reintentarlos es seguro.

## Cancelación

`CancelOrder`: si el pedido ya está `CANCELLED`, responde éxito sin cambios. Si está `PENDING_PAYMENT`, primero llama `catalogGateway.release(order.id)` y **solo si funciona** cambia el estado a `CANCELLED` (CA-O14). Si está `PAID`, `InvalidOrderStateError`.

## Adaptador `HttpCatalogGateway` (resiliencia)

- `fetch` nativo de Node con timeout `CATALOG_TIMEOUT_MS` (3000 por defecto) y cabecera `X-Internal-Key`. No hace falta `@nestjs/axios`.
- Un reintento solo ante error de red o timeout (todas las operaciones son seguras de reintentar).
- Traducción de errores: `409` de Catálogo → errores de dominio (`InsufficientStockError`, `ProductUnavailableError`); red, timeout o `5xx` → `CatalogUnavailableError` (`503`).
- Vive detrás del puerto `CatalogGateway`, así que las pruebas usan un `FakeCatalogGateway` y no necesitan red.

## Configuración

Variables: `PORT=3003`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `INTERNAL_API_KEY` (igual a la de catálogo), `CATALOG_SERVICE_URL`, `CATALOG_TIMEOUT_MS`, `FRONTEND_ORIGIN`. Se validan al arrancar.

## Verificación

1. Fase 4: dominio y casos de uso con `FakeCatalogGateway`, sin base de datos ni red.
2. Fase 5: infraestructura y E2E CA-O01 a CA-O18 con un catálogo simulado (servidor HTTP de prueba o `FakeCatalogGateway` inyectado).
3. Regression gate al cierre de cada fase.

Este documento no autoriza implementar hasta que la especificación quede aprobada.
