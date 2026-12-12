# Especificación: servicio de catálogo

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Propósito y alcance

Gestionar los productos de la tienda: descripciones, imágenes, categorías e inventario. Los estudiantes y docentes consultan el catálogo; el personal administrativo (`STAFF`) lo administra. El servicio también ofrece endpoints **internos** para que `orders-service` consulte precios y reserve o libere inventario.

- Puerto: **3002**. Base de datos propia: **`catalog-db`**. No se publica al host.
- Ruta pública vía Gateway: `/api/catalog/*` → `http://catalog-service:3002/catalog/*`.
- Fuera de alcance: búsqueda avanzada (sigue siendo un servicio futuro), variantes de producto, descuentos.

## Requisitos funcionales

- **RF-C01:** listar productos con paginación, búsqueda por texto (`query` sobre nombre y descripción), filtro por categoría, rango de precio (`minPrice`, `maxPrice`) y orden (`price_asc`, `price_desc`, `newest`).
- **RF-C02:** ver el detalle de un producto, con su categoría, imágenes e inventario disponible.
- **RF-C03:** `STAFF` crea, edita y desactiva productos. Desactivar es un borrado lógico (`isActive = false`).
- **RF-C04:** `STAFF` gestiona categorías: crear, editar y listar.
- **RF-C05:** `STAFF` ajusta el inventario (sumar o restar) sin dejar el stock negativo.
- **RF-C06:** `STAFF` sube imágenes de un producto, máximo 6 por producto.
- **RF-C07:** endpoints internos para Pedidos: consultar productos por lote, reservar inventario y liberarlo. Reservar y liberar son idempotentes por `reservationId`.
- **RF-C08:** seed de categorías y productos de ejemplo, solo en desarrollo e idempotente.
- **RF-C09:** `GET /health` devuelve `200 { "status": "ok" }`.

## Dominio

| Elemento | Reglas |
| --- | --- |
| `Product` | `id`, `sku`, `name`, `description`, `price: Money`, `categoryId`, `imageUrls[]`, `stock: Stock`, `isActive`, `createdAt`, `updatedAt`. `name` de 3 a 120 caracteres; `description` hasta 2000; `imageUrls` hasta 6. |
| `Category` | `id`, `name` (único), `slug` (único, derivado del nombre), `description?`. |
| `Money` (VO) | Entero mayor que 0, moneda COP. Métodos `multiply(n)` y `add(other)`. |
| `Sku` (VO) | Se normaliza a mayúsculas; debe cumplir `^[A-Z0-9-]{3,30}$`; único. |
| `Stock` (VO) | Entero mayor o igual a 0. Métodos `increase(n)` y `decrease(n)`; `decrease` lanza `InsufficientStockError` si no alcanza. |
| `InventoryReservation` | `reservationId`, `items[{ productId, quantity }]`, `status: RESERVED \| RELEASED`, `createdAt`. |

Errores de dominio (código → HTTP): `PRODUCT_NOT_FOUND` 404, `CATEGORY_NOT_FOUND` 404, `DUPLICATE_SKU` 409, `DUPLICATE_CATEGORY` 409, `INSUFFICIENT_STOCK` 409, `PRODUCT_UNAVAILABLE` 409, `TOO_MANY_IMAGES` 409, `RESERVATION_RELEASED` 409, `UNSUPPORTED_IMAGE_TYPE` 415, `IMAGE_TOO_LARGE` 413, `VALIDATION_ERROR` 400.

Reglas de reserva precisadas durante la Fase 2:

- Reservar con un `reservationId` que ya fue liberado responde `409 RESERVATION_RELEASED` (no se reutiliza una reserva cerrada).
- Liberar un `reservationId` que nunca se reservó responde `200 RELEASED` sin tocar el stock, para que la compensación de Pedidos siempre se pueda reintentar.
- Dos categorías no pueden tener el mismo nombre aunque difieran en tildes o mayúsculas: se comparan por `slug`.

## Criterios de aceptación

- **CA-C01:** Dado un token válido de `STUDENT` o `TEACHER`, cuando llama `GET /catalog/products`, entonces recibe `200` con `{ items, page, limit, total, totalPages }` y solo productos activos.
- **CA-C02:** Dado un producto existente y activo, cuando se pide `GET /catalog/products/:id`, entonces recibe `200` con el detalle; si no existe, o está inactivo y quien pide no es `STAFF`, recibe `404 PRODUCT_NOT_FOUND`.
- **CA-C03:** Dado un usuario `STAFF`, cuando crea un producto válido, entonces recibe `201`; con rol `STUDENT` o `TEACHER` recibe `403 FORBIDDEN`.
- **CA-C04:** Dado un SKU que ya existe, cuando se crea otro producto con ese SKU, entonces recibe `409 DUPLICATE_SKU`.
- **CA-C05:** Dado un precio no entero o menor o igual a 0, o un nombre fuera de rango, cuando se crea o edita el producto, entonces recibe `400` con detalle; si la categoría no existe, `404 CATEGORY_NOT_FOUND`.
- **CA-C06:** Dada una petición sin token o con token inválido, cuando llama cualquier ruta protegida, entonces recibe `401`.
- **CA-C07:** Dado un ajuste de inventario que dejaría el stock negativo, cuando `STAFF` lo envía, entonces recibe `409 INSUFFICIENT_STOCK` y el stock no cambia.
- **CA-C08:** Dado un producto desactivado, cuando se lista el catálogo o se intenta reservar, entonces no aparece en el listado y la reserva responde `409 PRODUCT_UNAVAILABLE`.
- **CA-C09:** Dada una subida de imagen, cuando el archivo no es PNG, JPEG o WebP (según su firma real), entonces recibe `415`; cuando supera `MAX_IMAGE_MB` (2 MB), `413`.
- **CA-C10:** Dada una reserva de varios productos donde uno no alcanza, cuando se llama `reserve`, entonces ningún stock cambia y se responde `409 INSUFFICIENT_STOCK` indicando los `productId` afectados en `details`.
- **CA-C11:** Dada una reserva ya hecha, cuando se repite `reserve` con el mismo `reservationId`, entonces responde `200 RESERVED` sin descontar el stock otra vez.
- **CA-C12:** Dada una reserva `RESERVED`, cuando se llama `release`, entonces repone el stock y queda `RELEASED`; repetir `release` responde `200` sin cambiar nada.
- **CA-C13:** Dada una petición a `/internal/*` sin `X-Internal-Key` válida, cuando llega al servicio, entonces recibe `403`; y por el Gateway `/api/internal/*` responde `404`.
- **CA-C14:** Dadas dos reservas concurrentes sobre la última unidad de un producto, cuando se procesan, entonces solo una tiene éxito y la otra recibe `409 INSUFFICIENT_STOCK`.

## Contrato HTTP

Formato de error común: `{ "statusCode": number, "code": "SNAKE_CASE", "message": "texto en español", "details"?: [] }`.

### Rutas públicas (vía Gateway como `/api/catalog/...`)

Requieren JWT, excepto `GET /catalog/uploads/:file`.

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| `GET` | `/catalog/products` | cualquiera | Listado. Query: `page` (1), `limit` (12, máx. 50), `query`, `categoryId`, `minPrice`, `maxPrice`, `sort` (`price_asc`, `price_desc`, `newest`). `STAFF` puede pedir `includeInactive=true`. |
| `GET` | `/catalog/products/:id` | cualquiera | Detalle |
| `POST` | `/catalog/products` | `STAFF` | Crear |
| `PUT` | `/catalog/products/:id` | `STAFF` | Editar |
| `DELETE` | `/catalog/products/:id` | `STAFF` | Desactivar (`isActive = false`) |
| `PATCH` | `/catalog/products/:id/inventory` | `STAFF` | Body `{ "delta": 5 }` (positivo o negativo, entero distinto de 0) |
| `POST` | `/catalog/products/:id/images` | `STAFF` | `multipart/form-data`, campo `file` |
| `GET` | `/catalog/categories` | cualquiera | Listar |
| `POST` | `/catalog/categories` | `STAFF` | Crear |
| `PUT` | `/catalog/categories/:id` | `STAFF` | Editar |
| `GET` | `/catalog/uploads/:file` | público | Sirve imágenes (un `<img>` no puede enviar JWT) |

Ejemplo de producto:

```json
{
  "id": "4b1f0c2e-…",
  "sku": "CAM-UV-001",
  "name": "Camiseta Univalle",
  "description": "Algodón, cuello redondo",
  "price": 45000,
  "category": { "id": "9a2d…", "name": "Ropa", "slug": "ropa" },
  "imageUrls": ["/api/catalog/uploads/1f3c…-cam-uv-001.webp"],
  "stock": 25,
  "isActive": true,
  "createdAt": "2026-12-11T15:04:00.000Z",
  "updatedAt": "2026-12-11T15:04:00.000Z"
}
```

### Rutas internas (solo red Docker, cabecera `X-Internal-Key`)

| Método | Ruta | Body / Query | Respuesta |
| --- | --- | --- | --- |
| `GET` | `/internal/products?ids=a,b,c` | — | `200 [{ id, sku, name, price, imageUrl, stock, isActive }]` |
| `POST` | `/internal/inventory/reserve` | `{ reservationId, items: [{ productId, quantity }] }` | `200 { reservationId, status: "RESERVED" }` o `409` |
| `POST` | `/internal/inventory/release` | `{ reservationId }` | `200 { reservationId, status: "RELEASED" }` |

### `GET /health`

`200 { "status": "ok" }`.

## Modelo de datos (MongoDB)

- `products`: documento como el dominio; índice único en `sku`; índice de texto en `name` y `description`; índice en `categoryId`.
- `categories`: índices únicos en `slug` y en `name`.
- `reservations`: `_id = reservationId`, `items`, `status`, `createdAt`.

## Seguridad

- `JwtAuthGuard` y `RolesGuard` propios (sin librería compartida), verificando con el mismo `JWT_SECRET` que `users-service`.
- `InternalKeyGuard` para `/internal/*` con comparación en tiempo constante.
- Helmet, CORS solo al origen del frontend, `ValidationPipe` global con `whitelist` y `forbidNonWhitelisted`, `@nestjs/throttler` global.
- Imágenes: tipo validado por **firma real del archivo** (magic bytes de PNG, JPEG o WebP), no por la extensión ni el `Content-Type`; nombre aleatorio (UUID).
- Variables de entorno validadas al arrancar: si falta una obligatoria, el servicio no inicia y dice cuál.

## Datos de desarrollo (seed)

Solo si `NODE_ENV !== 'production'` e idempotente: 3 categorías (`Ropa`, `Papelería`, `Accesorios`) y 12 productos con stock entre 5 y 40, nombres de merchandising universitario e imágenes SVG de ejemplo en blanco, negro y rojo tomadas de `seed-assets/`.

## Pruebas exigidas

- Dominio: `Money`, `Sku`, `Stock` (válidos e inválidos).
- Casos de uso con repositorios en memoria: todos, incluyendo reserva todo-o-nada, idempotencia y compensación.
- E2E (Supertest + `mongodb-memory-server`): CA-C01 a CA-C14.
- Cobertura mínima 80 % en `domain` y `application`.
