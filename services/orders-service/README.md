# orders-service

Microservicio de **pedidos** de Univalle Shop: carrito de compras, checkout y estado de los pedidos.
Especificación: [`specs/05-orders-service`](../../specs/05-orders-service/spec.md).

| Dato | Valor |
| --- | --- |
| Puerto | 3003 (solo red interna de Docker; el navegador entra por el Gateway en `/api/orders/*`) |
| Base de datos | `orders-db` (MongoDB), colecciones `carts` (`_id = userId`) y `orders` |
| Depende de | `catalog-service` por REST interno (`/internal/*` con `X-Internal-Key`) |
| Lo usa | `payments-service` (consulta el pedido y lo marca como pagado) |
| Roles | cualquier usuario autenticado; cada uno solo ve su carrito y sus pedidos |

## Arquitectura (Clean Architecture + hexagonal)

```
src/
├── domain/            Money, OrderNumber, OrderStatus · Cart, CartItem, Order · errores de negocio
├── application/       orders.ports.ts (puertos) · vistas de salida · 11 casos de uso
├── infrastructure/
│   ├── persistence/   esquemas Mongoose y repositorios Mongo (con sus mappers)
│   ├── clients/       HttpCatalogGateway: fetch con timeout, un reintento y traducción de errores
│   ├── http/          controladores (carrito, pedidos, internos, health), DTOs y filtro de errores
│   ├── security/      JwtAuthGuard, @CurrentUser, InternalKeyGuard
│   ├── system/        UUID, número de pedido UV-XXXXXXXX y reloj
│   └── config/        validación de variables de entorno al arrancar
├── orders-core.module.ts   raíz de composición: puerto → adaptador
├── orders.module.ts        core + límite de peticiones (lo que arranca en producción)
├── configure-app.ts        helmet, CORS, validación y errores
└── main.ts
```

## Checkout (saga con compensación)

1. Lee el carrito (vacío → `409 EMPTY_CART`).
2. Pide a Catálogo los precios y el stock **actuales** (caído → `503 CATALOG_UNAVAILABLE`, el carrito queda igual).
3. Reserva el inventario con `reservationId = id del pedido` (idempotente).
4. Guarda el pedido `PENDING_PAYMENT`. Si falla, **libera la reserva** (compensación) y responde 500.
5. Vacía el carrito.

Cancelar libera primero la reserva en Catálogo; si Catálogo no responde, el pedido sigue pendiente (`503`).

## Variables de entorno

Copia `.env.example` como `.env` en esta carpeta. Obligatorias: `MONGO_URI`, `JWT_SECRET` (igual al de users-service),
`INTERNAL_API_KEY` (igual en catálogo, pedidos y pagos) y `CATALOG_SERVICE_URL`. Opcional: `CATALOG_TIMEOUT_MS` (3000).

## Cómo correrlo sin Docker

```bash
cp services/orders-service/.env.example services/orders-service/.env   # y ajusta MONGO_URI, JWT_SECRET, CATALOG_SERVICE_URL
npm run dev:orders
```

Necesita MongoDB en `127.0.0.1:27017` y catalog-service corriendo para agregar productos y hacer checkout.

## Pruebas

```bash
cd services/orders-service
npm test          # unitarias (dominio, casos de uso, cliente HTTP de Catálogo) + E2E CA-O01 a CA-O18
npm run test:cov  # cobertura de domain y application (mínimo 80 %)
```

Las E2E usan un MongoDB temporal (`mongodb-memory-server`) y reemplazan Catálogo por uno simulado.

## Endpoints

Públicos (vía Gateway como `/api/orders/...`, todos con JWT):

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/orders/cart` | ver el carrito (vacío si no existe) |
| POST | `/orders/cart/items` `{ productId, quantity }` | agregar (suma, tope 10 por línea) |
| PATCH | `/orders/cart/items/:productId` `{ quantity }` | cambiar la cantidad |
| DELETE | `/orders/cart/items/:productId` | quitar un producto |
| DELETE | `/orders/cart` | vaciar el carrito |
| POST | `/orders/checkout` `{ deliveryMethod: "PICKUP_ON_CAMPUS", notes? }` | crear el pedido |
| GET | `/orders?page&limit` | historial propio, del más nuevo al más antiguo |
| GET | `/orders/:id` | detalle de un pedido propio |
| POST | `/orders/:id/cancel` | cancelar un pedido pendiente |
| GET | `/health` | estado (sin JWT) |

Internos (solo red Docker, cabecera `X-Internal-Key`; los usa payments-service):

| Método | Ruta |
| --- | --- |
| GET | `/internal/orders/:id` → `{ id, userId, total, status }` |
| POST | `/internal/orders/:id/mark-paid` `{ paymentId, paymentReference }` |
