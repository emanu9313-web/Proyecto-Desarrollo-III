# Especificación: servicio de pedidos

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Propósito y alcance

Gestionar el carrito de cada usuario, el proceso de compra (checkout) y el historial de pedidos. Se apoya en `catalog-service` para validar productos, recalcular precios y reservar o liberar inventario. El estado `PAID` solo lo activa `payments-service` mediante un endpoint interno.

- Puerto: **3003**. Base de datos propia: **`orders-db`**. No se publica al host.
- Ruta pública vía Gateway: `/api/orders/*` → `http://orders-service:3003/orders/*`.
- Fuera de alcance: envíos a domicilio, expiración automática de pedidos pendientes y reembolsos de pedidos ya pagados desde la UI.

## Requisitos funcionales

- **RF-O01:** cada usuario tiene un carrito persistente, identificado por el `sub` del JWT.
- **RF-O02:** agregar, cambiar cantidad y quitar ítems, y vaciar el carrito.
- **RF-O03:** al agregar, validar contra Catálogo que el producto exista, esté activo y tenga stock.
- **RF-O04:** el `checkout` convierte el carrito en un pedido `PENDING_PAYMENT`, recalcula los precios con Catálogo (nunca confía en los del cliente) y reserva el inventario.
- **RF-O05:** historial de pedidos del usuario y detalle de un pedido propio.
- **RF-O06:** cancelar un pedido en `PENDING_PAYMENT`, liberando el inventario.
- **RF-O07:** el estado `PAID` solo lo activa `payments-service` con `POST /internal/orders/:id/mark-paid`. No existe endpoint público para marcar un pedido como pagado.
- **RF-O08:** endpoint interno para que Pagos consulte un pedido (dueño, total y estado) antes de cobrar.
- **RF-O09:** `GET /health` devuelve `200 { "status": "ok" }`.

## Dominio

| Elemento | Reglas |
| --- | --- |
| `Cart` | `userId`, `items[]`, `updatedAt`. Máximo 20 líneas; cantidad por línea de 1 a 10. Método `total()`. |
| `CartItem` | `productId`, `sku`, `name`, `unitPrice: Money`, `quantity`, `imageUrl` (instantánea al momento de agregar). |
| `Order` | `id` (UUID), `orderNumber` (`UV-` + 8 caracteres alfanuméricos en mayúscula), `userId`, `items[]` (instantánea con `subtotal`), `total`, `status`, `deliveryMethod`, `notes?`, `paymentId?`, `paymentReference?`, `paidAt?`, `createdAt`, `updatedAt`. |
| `OrderStatus` | `PENDING_PAYMENT → PAID` o `PENDING_PAYMENT → CANCELLED`. Otras transiciones lanzan `InvalidOrderStateError`. `markPaid(paymentId, reference)` solo desde `PENDING_PAYMENT`; repetirlo con el mismo `paymentId` es idempotente. |
| `deliveryMethod` | `PICKUP_ON_CAMPUS` (único valor en esta entrega). |
| `Money` (VO) | Entero mayor que 0, COP (copia propia del servicio). |

Errores de dominio (código → HTTP): `EMPTY_CART` 409, `CART_LIMIT_EXCEEDED` 409, `CART_ITEM_NOT_FOUND` 404, `PRODUCT_NOT_FOUND` 404, `PRODUCT_UNAVAILABLE` 409, `INSUFFICIENT_STOCK` 409, `ORDER_NOT_FOUND` 404, `INVALID_ORDER_STATE` 409, `ORDER_NOT_PAYABLE` 409, `ORDER_ALREADY_PAID` 409, `CATALOG_UNAVAILABLE` 503, `VALIDATION_ERROR` 400.

Reglas precisadas durante la Fase 4:

- Agregar un producto que ya está en el carrito suma las cantidades y **se limita a 10** (no es error); el stock se revisa contra la cantidad resultante.
- Cambiar la cantidad (`PATCH`) de un producto que no está en el carrito responde `404 CART_ITEM_NOT_FOUND`; si el producto ya no está activo en Catálogo, `409 PRODUCT_UNAVAILABLE`.
- Quitar un ítem y vaciar el carrito son idempotentes.
- `GET /orders/cart` devuelve `{ items, itemCount, total, updatedAt }`; `itemCount` es la suma de unidades (para el contador de la navbar).
- En el checkout, el pedido se arma y valida **antes** de reservar inventario; si el pedido ya se guardó pero falla el vaciado del carrito, el pedido sigue siendo válido y se devuelve.
- Notas del pedido: máximo 500 caracteres.

## Criterios de aceptación

- **CA-O01:** Dado un usuario sin carrito previo, cuando llama `GET /orders/cart`, entonces recibe `200` con un carrito vacío.
- **CA-O02:** Dado un producto válido, cuando lo agrega, entonces recibe `200` con el carrito; agregar el mismo producto suma las cantidades, con tope 10.
- **CA-O03:** Dado un producto inactivo, cuando lo agrega, entonces recibe `409 PRODUCT_UNAVAILABLE`; si el producto no existe, `404 PRODUCT_NOT_FOUND`.
- **CA-O04:** Dada una cantidad mayor al stock disponible, cuando agrega o actualiza, entonces recibe `409 INSUFFICIENT_STOCK`.
- **CA-O05:** Dada una cantidad 0, negativa o no entera, cuando agrega o actualiza, entonces recibe `400`.
- **CA-O06:** Dados dos usuarios, cuando uno opera, entonces nunca ve ni modifica el carrito o los pedidos del otro: siempre se usa el `sub` del token, nunca un `userId` del body o de la URL.
- **CA-O07:** Dado un carrito vacío, cuando hace `checkout`, entonces recibe `409 EMPTY_CART`.
- **CA-O08:** Dado un carrito válido, cuando hace `checkout`, entonces recibe `201` con un pedido `PENDING_PAYMENT`, el total calculado con los precios actuales de Catálogo, el stock descontado y el carrito vacío.
- **CA-O09:** Dado un stock insuficiente, cuando hace `checkout`, entonces recibe `409 INSUFFICIENT_STOCK`; no se crea pedido, no cambia el stock y el carrito queda intacto.
- **CA-O10:** Dado que Catálogo está caído o no responde a tiempo, cuando hace `checkout`, entonces recibe `503 CATALOG_UNAVAILABLE`; no se crea pedido y el carrito queda intacto. Ver el carrito sigue funcionando.
- **CA-O11:** Dado que falla el guardado del pedido después de reservar, cuando ocurre el `checkout`, entonces se libera la reserva (compensación) y se responde `500` o `503`.
- **CA-O12:** Dado un usuario con pedidos, cuando llama `GET /orders`, entonces recibe solo sus pedidos, paginados y del más nuevo al más antiguo; `GET /orders/:id` de otro usuario responde `404 ORDER_NOT_FOUND`.
- **CA-O13:** Dado un pedido `PENDING_PAYMENT`, cuando llama `POST /orders/:id/cancel`, entonces recibe `200` con estado `CANCELLED` y el stock repuesto; repetir la cancelación responde `200` (idempotente). Sobre un pedido `PAID` responde `409 INVALID_ORDER_STATE`.
- **CA-O14:** Dado que la liberación en Catálogo falla al cancelar, cuando cancela, entonces el pedido no cambia de estado y se responde `503` (el usuario puede reintentar).
- **CA-O15:** Dada una petición sin token, cuando llama cualquier ruta pública, entonces recibe `401`.
- **CA-O16:** Dada una `X-Internal-Key` válida, cuando se llama `GET /internal/orders/:id`, entonces responde `200 { id, userId, total, status }`; sin clave, `403`; y no es accesible por el Gateway.
- **CA-O17:** Dado un pedido `PENDING_PAYMENT`, cuando se llama `POST /internal/orders/:id/mark-paid`, entonces responde `200` y el pedido queda `PAID` con `paymentId`, `paymentReference` y `paidAt`; repetir con el mismo `paymentId` responde `200` (idempotente).
- **CA-O18:** Dado un pedido `CANCELLED`, cuando se llama `mark-paid`, entonces responde `409 ORDER_NOT_PAYABLE`; sobre un pedido `PAID` con otro `paymentId`, `409 ORDER_ALREADY_PAID`; sobre un pedido inexistente, `404 ORDER_NOT_FOUND`.

## Contrato HTTP

Formato de error común: `{ "statusCode", "code", "message", "details"? }`.

### Rutas públicas (vía Gateway como `/api/orders/...`, todas con JWT)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/orders/cart` | Ver carrito |
| `POST` | `/orders/cart/items` | Body `{ "productId": "…", "quantity": 2 }` |
| `PATCH` | `/orders/cart/items/:productId` | Body `{ "quantity": 3 }` |
| `DELETE` | `/orders/cart/items/:productId` | Quitar ítem |
| `DELETE` | `/orders/cart` | Vaciar carrito |
| `POST` | `/orders/checkout` | Body `{ "deliveryMethod": "PICKUP_ON_CAMPUS", "notes": "opcional" }` → `201` pedido |
| `GET` | `/orders` | Historial paginado (`page`, `limit`) |
| `GET` | `/orders/:id` | Detalle |
| `POST` | `/orders/:id/cancel` | Cancelar |

Las rutas fijas (`cart`, `checkout`) se declaran antes de `:id` en el controlador.

Ejemplo de pedido:

```json
{
  "id": "0f8c…",
  "orderNumber": "UV-7K3Q9XZA",
  "status": "PENDING_PAYMENT",
  "items": [{ "productId": "4b1f…", "sku": "CAM-UV-001", "name": "Camiseta Univalle", "unitPrice": 45000, "quantity": 2, "subtotal": 90000, "imageUrl": "/api/catalog/uploads/…" }],
  "total": 90000,
  "deliveryMethod": "PICKUP_ON_CAMPUS",
  "createdAt": "2026-12-11T15:04:00.000Z",
  "updatedAt": "2026-12-11T15:04:00.000Z"
}
```

### Rutas internas (solo red Docker, cabecera `X-Internal-Key`; las usa `payments-service`)

| Método | Ruta | Body | Respuesta |
| --- | --- | --- | --- |
| `GET` | `/internal/orders/:id` | — | `200 { id, userId, total, status }` |
| `POST` | `/internal/orders/:id/mark-paid` | `{ paymentId, paymentReference }` | `200 { id, status: "PAID" }` |

### Llamadas salientes a `catalog-service`

`GET /internal/products?ids=…`, `POST /internal/inventory/reserve` y `POST /internal/inventory/release`, con `X-Internal-Key`.

## Modelo de datos (MongoDB)

- `carts`: `_id = userId`, `items[]`, `updatedAt` (garantiza un carrito por usuario).
- `orders`: `_id = UUID`, índice único en `orderNumber`, índice compuesto `(userId, createdAt desc)`.

## Seguridad

- `JwtAuthGuard` propio con el mismo `JWT_SECRET`; el decorador `@CurrentUser()` entrega el `sub`.
- `InternalKeyGuard` para `/internal/*`.
- Helmet, CORS, `ValidationPipe` global estricto y throttler global.

## Pruebas exigidas

- Dominio: `Cart` (límites, suma de cantidades, total) y `Order` (transiciones de estado e idempotencia de `markPaid`).
- Casos de uso con `FakeCatalogGateway` y repositorios en memoria: todos. En `Checkout`: éxito, stock insuficiente, catálogo caído y fallo al guardar con compensación (verificar que se llamó `release`).
- E2E (Supertest + `mongodb-memory-server` + catálogo simulado): CA-O01 a CA-O18.
- Integración real con `scripts/smoke-test.sh` contra Docker Compose (Fase 9).
- Cobertura mínima 80 % en `domain` y `application`.
