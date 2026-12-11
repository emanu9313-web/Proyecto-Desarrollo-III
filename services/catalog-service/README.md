# catalog-service

Microservicio de **catálogo** de Univalle Shop: productos, descripciones, imágenes, categorías e inventario.
Especificación: [`specs/04-catalog-service`](../../specs/04-catalog-service/spec.md).

| Dato | Valor |
| --- | --- |
| Puerto | 3002 (solo red interna de Docker; el navegador entra por el Gateway en `/api/catalog/*`) |
| Base de datos | `catalog-db` (MongoDB), colecciones `products`, `categories` y `reservations` |
| Imágenes | Carpeta `UPLOADS_DIR` (volumen Docker `catalog-uploads`), servidas en `/catalog/uploads/<archivo>` |
| Roles | `STUDENT` y `TEACHER` consultan; `STAFF` administra |

## Arquitectura (Clean Architecture + hexagonal)

```
src/
├── domain/            Money, Sku, Stock · Product, Category, InventoryReservation · errores de negocio
├── application/       catalog.ports.ts (puertos) · vistas de salida · 13 casos de uso
├── infrastructure/
│   ├── persistence/   esquemas Mongoose, mappers y repositorios Mongo (descuento atómico de stock)
│   ├── http/          controladores, DTOs y filtro de errores
│   ├── security/      JwtAuthGuard, RolesGuard (@Roles('STAFF')), InternalKeyGuard
│   ├── storage/       DiskImageStorage y detección de tipo por firma real (magic bytes)
│   ├── system/        UUID y reloj
│   ├── config/        validación de variables de entorno al arrancar
│   └── seed/          catálogo de ejemplo (3 categorías, 12 productos, SVG en seed-assets/)
├── catalog-core.module.ts   raíz de composición: puerto → adaptador
├── catalog.module.ts        core + límite de peticiones (lo que arranca en producción)
├── configure-app.ts         helmet, CORS, validación, errores e imágenes estáticas
└── main.ts
```

## Variables de entorno

Copia `.env.example` como `.env` en esta carpeta. Obligatorias: `MONGO_URI`, `JWT_SECRET` (igual al de users-service y del Gateway) e `INTERNAL_API_KEY` (igual en catálogo, pedidos y pagos). Si falta alguna, el servicio no arranca y dice cuál.

## Cómo correrlo sin Docker

```bash
cp services/catalog-service/.env.example services/catalog-service/.env   # y ajusta MONGO_URI, JWT_SECRET, carpetas
npm run dev:catalog
```

Con MongoDB en `127.0.0.1:27017`, al arrancar en desarrollo carga el catálogo de ejemplo.

## Pruebas

```bash
cd services/catalog-service
npm test          # unitarias (dominio y casos de uso) + E2E CA-C01 a CA-C14
npm run test:cov  # cobertura de domain y application (mínimo 80 %)
```

Las E2E levantan un MongoDB temporal con `mongodb-memory-server` (la primera vez descarga el binario).

## Endpoints

Públicos (vía Gateway como `/api/catalog/...`, con JWT salvo las imágenes):

| Método | Ruta | Rol |
| --- | --- | --- |
| GET | `/catalog/products?page&limit&query&categoryId&minPrice&maxPrice&sort` | cualquiera |
| GET | `/catalog/products/:id` | cualquiera |
| POST · PUT · DELETE | `/catalog/products[/:id]` | STAFF |
| PATCH | `/catalog/products/:id/inventory` `{ "delta": 5 }` | STAFF |
| POST | `/catalog/products/:id/images` (multipart, campo `file`) | STAFF |
| GET · POST · PUT | `/catalog/categories[/:id]` | GET cualquiera; escritura STAFF |
| GET | `/catalog/uploads/:archivo` | público |
| GET | `/health` | público |

Internos (solo red Docker, cabecera `X-Internal-Key`; los usa orders-service):

| Método | Ruta |
| --- | --- |
| GET | `/internal/products?ids=a,b,c` |
| POST | `/internal/inventory/reserve` `{ reservationId, items: [{ productId, quantity }] }` |
| POST | `/internal/inventory/release` `{ reservationId }` |
