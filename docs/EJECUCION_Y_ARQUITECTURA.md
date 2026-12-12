# Univalle Shop — Ejecución y arquitectura (Entrega 2)

> Documento para que cualquier compañero que nunca vio el proyecto pueda levantarlo, probarlo y entender cómo
> está construido. Todos los comandos son reales y se pueden copiar. En Windows, los scripts `.sh` se ejecutan
> con **Git Bash** o **WSL** (no con PowerShell ni CMD).

## Índice

1. [Qué es Univalle Shop y qué incluye esta versión](#1-qué-es-univalle-shop-y-qué-incluye-esta-versión)
2. [Requisitos previos](#2-requisitos-previos)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Variables de entorno](#4-variables-de-entorno)
5. [Ejecutar con Docker (recomendado)](#5-ejecutar-con-docker-recomendado)
6. [Ejecutar sin Docker (desarrollo local)](#6-ejecutar-sin-docker-desarrollo-local)
7. [Verificación del sistema](#7-verificación-del-sistema)
8. [Cómo probar la pasarela simulada](#8-cómo-probar-la-pasarela-simulada)
9. [Cómo se conectan los microservicios](#9-cómo-se-conectan-los-microservicios)
10. [Explicación archivo por archivo](#10-explicación-archivo-por-archivo)
11. [Librerías usadas](#11-librerías-usadas)
12. [Pruebas](#12-pruebas)
13. [Solución de problemas](#13-solución-de-problemas)
14. [Cómo agregar el próximo microservicio](#14-cómo-agregar-el-próximo-microservicio)
15. [Glosario](#15-glosario)

---

## 1. Qué es Univalle Shop y qué incluye esta versión

Univalle Shop es la tienda universitaria de la Universidad del Valle: los estudiantes, docentes y personal
ingresan con su correo institucional (`@correounivalle.edu.co`), ven el catálogo, arman un carrito, confirman
un pedido para **recoger en el campus** y lo pagan en una pasarela **simulada**.

| Pieza | Puerto | Base de datos | Estado en esta versión |
|---|---|---|---|
| `frontend` (React + Vite, servido por nginx en Docker) | 3000 | — | Real: catálogo, detalle, carrito, pedidos y pago contra la API |
| `api-gateway` (NestJS) | 8080 | — | Real: única puerta de entrada; valida el JWT y reenvía |
| `users-service` (auth, NestJS) | 3001 | `users-db` | Real (Entrega 1): login y `/auth/me` |
| `catalog-service` (NestJS) | 3002 | `catalog-db` | Real: productos, categorías, inventario, imágenes |
| `orders-service` (NestJS) | 3003 | `orders-db` | Real: carrito, checkout, historial, cancelación |
| `payments-service` (NestJS) | 3004 | `payments-db` | **Simulado**: pasarela de pagos académica, no mueve dinero |

- **Real**: guarda en MongoDB y aplica reglas de negocio de verdad (stock, estados, precios vigentes).
- **Simulado**: la pasarela de pagos decide aprobado/rechazado/error según la tarjeta o el banco *de prueba*
  ([sección 8](#8-cómo-probar-la-pasarela-simulada)). Nunca guarda ni registra el número completo, el CVV ni el vencimiento.
- **Sigue en mock**: los módulos de **búsqueda avanzada** y **recomendaciones** del frontend
  (`frontend/src/modules/search`, `frontend/src/modules/recommendations`). La búsqueda por texto visible ya usa
  el catálogo real (`?q=`).
- **Panel STAFF** (`/admin/catalogo`, FE-17): crear y editar productos, inventario, imágenes, activar/desactivar y categorías.

## 2. Requisitos previos

| Herramienta | Versión mínima | Verificar con | Salida esperada (ejemplo) |
|---|---|---|---|
| Node.js | 18 (probado con 24) | `node -v` | `v24.18.0` |
| npm | 9 | `npm -v` | `11.x` |
| Git | 2.30 | `git --version` | `git version 2.4x` |
| Docker Desktop / Engine | 24 | `docker -v` | `Docker version 27.x` |
| Docker Compose v2 | 2.20 | `docker compose version` | `Docker Compose version v2.x` |
| curl (para el smoke test) | cualquiera | `curl --version` | `curl 8.x` |
| Git Bash o WSL (solo Windows) | — | abrir *Git Bash* | prompt `$` |

Docker solo es necesario para el camino recomendado (sección 5). Sin Docker se necesita MongoDB 7 local (sección 6).

## 3. Estructura del repositorio

```text
Proyecto-Desarrollo-III/
├── package.json              # monorepo con npm workspaces; scripts dev:* y smoke
├── package-lock.json         # versiones exactas (los Dockerfile hacen npm ci con él)
├── docker-compose.yml        # 10 contenedores: 4 BD + 5 servicios Node + frontend
├── .env.example              # variables compartidas (JWT_SECRET, INTERNAL_API_KEY, URLs)
├── .dockerignore / .gitattributes
├── docs/
│   ├── baseline.md           # línea base y desviaciones registradas
│   └── EJECUCION_Y_ARQUITECTURA.md   # este documento
├── specs/                    # especificaciones SDD (una carpeta por servicio + frontend)
├── scripts/
│   ├── smoke-test.sh         # prueba de humo de punta a punta (sección 7)
│   ├── check-docs-coverage.sh    # falla si un .ts/.tsx no aparece en este documento
│   ├── check-guide-comments.sh   # falla si un archivo no tiene el comentario PROPÓSITO:
│   └── verify-comments-only.mjs  # (rama feature/comentarios-guia) falla si un cambio toca algo más que comentarios
├── services/
│   ├── users-service/        # autenticación (Entrega 1)
│   ├── api-gateway/          # puerta de entrada /api/*
│   ├── catalog-service/      # productos, categorías, inventario, imágenes (+ seed-assets/)
│   ├── orders-service/       # carrito y pedidos
│   └── payments-service/     # pasarela simulada
│       # cada servicio: src/{domain,application,infrastructure}, test/, Dockerfile, .env.example, README.md
└── frontend/
    ├── Dockerfile, nginx.conf    # build de Vite servido por nginx
    ├── public/campus/            # fotos de los productos mock
    └── src/
        ├── main.tsx, app/        # router (App.tsx), AuthContext, CartContext, estilos
        ├── shared/               # api-client.ts (HTTP), ui.tsx (badges, modal, paginador)
        └── modules/              # catalog, cart, orders, payments, search, recommendations
            # cada módulo: ports/ (contratos), adapters/ (http-* reales o mock-*), pages/
```

Las capas de cada servicio NestJS siguen Clean Architecture: `domain` (entidades, value objects, errores; no
importa nada externo) ← `application` (puertos y casos de uso) ← `infrastructure` (Mongo, HTTP, seguridad, clientes).

## 4. Variables de entorno

Los archivos `.env` **no se suben a Git** (están en `.gitignore`). Se crean copiando los `.env.example`:

```bash
cp .env.example .env
cp services/catalog-service/.env.example  services/catalog-service/.env    # solo sin Docker
cp services/orders-service/.env.example   services/orders-service/.env     # solo sin Docker
cp services/payments-service/.env.example services/payments-service/.env   # solo sin Docker
```

**Con Docker solo se necesita el `.env` de la raíz**. Sin Docker, users-service y api-gateway también leen el `.env` de la raíz (`envFilePath: ['../../.env', '.env']`), mientras que catalog, orders y payments leen el `.env` de su propia carpeta. Con Docker,: `docker-compose.yml` toma de ahí `JWT_SECRET` e
`INTERNAL_API_KEY` y se los pasa a todos los servicios, así siempre son iguales.

**Sincronizar los secretos.** Genera valores largos y aleatorios una sola vez y pégalos en **todos** los `.env`
que los piden:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # úsalo para JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # úsalo para INTERNAL_API_KEY
```

### `.env` de la raíz (Docker Compose)

| Variable | Qué hace | Valor de desarrollo | Debe ser igual en |
|---|---|---|---|
| `JWT_SECRET` | Firma (users) y verifica (gateway, catalog, orders, payments) los tokens | aleatorio largo | todos los servicios |
| `INTERNAL_API_KEY` | Clave de la cabecera `X-Internal-Key` en las llamadas `/internal/*` | aleatorio largo | catalog, orders, payments |
| `FRONTEND_ORIGIN` | Origen permitido por CORS | `http://localhost:3000` | todos |
| `VITE_API_URL` | URL del Gateway que usa el navegador (se fija al construir el frontend) | `http://localhost:8080/api` | frontend |
| `NODE_ENV` | `development` carga los datos de ejemplo (seed) | `development` | todos |
| `CATALOG/ORDERS/PAYMENTS_SERVICE_URL` | Destinos del Gateway | `http://<servicio>:300X` | — (compose ya los fija) |

### Por servicio (desarrollo sin Docker)

| Servicio | Variable | Qué hace | Valor de desarrollo local |
|---|---|---|---|
| users-service (lee el `.env` de la raíz) | `PORT` · `MONGO_URI` · `JWT_SECRET` · `BCRYPT_ROUNDS` | puerto, BD propia, firma del token, costo del hash | `3001` · `mongodb://127.0.0.1:27017/univalle_users` · (compartido) · `12` |
| catalog-service | `PORT` · `MONGO_URI` · `JWT_SECRET` · `INTERNAL_API_KEY` | puerto, BD propia, verificar token, llamadas internas | `3002` · `mongodb://127.0.0.1:27017/univalle_catalog` · (compartido) · (compartido) |
| catalog-service | `UPLOADS_DIR` · `UPLOADS_PUBLIC_PATH` · `MAX_IMAGE_MB` · `SEED_ASSETS_DIR` | dónde se guardan las imágenes, ruta pública, tamaño máx., SVG del seed | `./uploads` · `/api/catalog/uploads` · `2` · `./seed-assets` |
| orders-service | `PORT` · `MONGO_URI` · `JWT_SECRET` · `INTERNAL_API_KEY` | puerto, BD propia, token, llamadas internas | `3003` · `mongodb://127.0.0.1:27017/univalle_orders` · (compartido) · (compartido) |
| orders-service | `CATALOG_SERVICE_URL` · `CATALOG_TIMEOUT_MS` | a dónde llama para precios/stock y cuánto espera | `http://localhost:3002` · `3000` |
| payments-service | `PORT` · `MONGO_URI` · `JWT_SECRET` · `INTERNAL_API_KEY` | puerto, BD propia, token, llamadas internas | `3004` · `mongodb://127.0.0.1:27017/univalle_payments` · (compartido) · (compartido) |
| payments-service | `ORDERS_SERVICE_URL` · `ORDERS_TIMEOUT_MS` · `SIMULATED_LATENCY_MS` | a dónde llama para leer/marcar el pedido, espera, latencia simulada | `http://localhost:3003` · `3000` · `800` |
| api-gateway (lee el `.env` de la raíz) | `PORT` · `JWT_SECRET` · `AUTH/CATALOG/ORDERS/PAYMENTS_SERVICE_URL` | puerto, verificar token, destinos | `8080` · (compartido) · `http://localhost:3001…3004` |

Si falta una variable obligatoria, el servicio **no arranca** y el error dice cuál falta.

## 5. Ejecutar con Docker (recomendado)

```bash
git clone https://github.com/emanu9313-web/Proyecto-Desarrollo-III.git
cd Proyecto-Desarrollo-III
git checkout feature/entrega-2          # o main, cuando se integre
cp .env.example .env                    # y define JWT_SECRET e INTERNAL_API_KEY (sección 4)
docker compose up --build -d
```

La primera vez tarda varios minutos (descarga `mongo:7` y `node:24-bookworm-slim`, instala dependencias y compila).
Para saber si todo está listo:

```bash
docker compose ps
```

Salida esperada: **10 contenedores** y los que tienen healthcheck en `(healthy)`:

```text
NAME                 SERVICE            STATUS
...-users-db-1       users-db           Up (healthy)
...-catalog-db-1     catalog-db         Up (healthy)
...-orders-db-1      orders-db          Up (healthy)
...-payments-db-1    payments-db        Up (healthy)
...-users-service-1  users-service      Up (healthy)   0.0.0.0:3001->3001/tcp
...-catalog-service-1  catalog-service  Up (healthy)   3002/tcp
...-orders-service-1   orders-service   Up (healthy)   3003/tcp
...-payments-service-1 payments-service Up (healthy)   3004/tcp
...-api-gateway-1    api-gateway        Up (healthy)   0.0.0.0:8080->8080/tcp
...-frontend-1       frontend           Up             0.0.0.0:3000->8080/tcp
```

El orden de arranque lo controla `depends_on: condition: service_healthy`: cada BD → su servicio;
catalog → orders → payments; los cuatro servicios → gateway → frontend.

- Frontend: <http://localhost:3000>
- Gateway: <http://localhost:8080/health> (debe responder `{"status":"ok"...}`)

**Usuarios de prueba (seed, solo desarrollo)** — contraseña de desarrollo del seed: `Univalle2026*`

| Correo | Rol |
|---|---|
| `ana.gomez@correounivalle.edu.co` | STUDENT |
| `carlos.ruiz@correounivalle.edu.co` | TEACHER |
| `marta.diaz@correounivalle.edu.co` | STAFF (puede crear/editar productos y subir imágenes) |

Comandos útiles:

```bash
docker compose logs -f orders-service      # ver los logs de un servicio
docker compose restart payments-service    # reiniciar uno
docker compose up --build -d catalog-service   # reconstruir uno tras cambiar su código
docker compose down                        # apagar (conserva los datos)
docker compose down -v                     # apagar y BORRAR volúmenes (BD e imágenes): reinicio desde cero
```

## 6. Ejecutar sin Docker (desarrollo local)

1. Instala dependencias una sola vez desde la raíz: `npm install`.
2. En el `.env` de la **raíz** usa valores locales para users-service y el Gateway: `MONGO_URI=mongodb://127.0.0.1:27017/univalle_users`, `AUTH_SERVICE_URL=http://localhost:3001`, `CATALOG_SERVICE_URL=http://localhost:3002`, `ORDERS_SERVICE_URL=http://localhost:3003`, `PAYMENTS_SERVICE_URL=http://localhost:3004`. Luego crea los `.env` de catalog, orders y payments (sección 4) cambiando los nombres de contenedor por `localhost`/`127.0.0.1`
   (`mongodb://127.0.0.1:27017/...`, `http://localhost:3002`, etc.) y en catalog `UPLOADS_DIR=./uploads`,
   `SEED_ASSETS_DIR=./seed-assets`.
3. Arranca MongoDB 7 en `127.0.0.1:27017` (servicio de Windows, `mongod --dbpath <carpeta>` o
   `docker run -p 27017:27017 mongo:7`). Un solo Mongo sirve: cada servicio usa **su propia base** (`univalle_users`,
   `univalle_catalog`, `univalle_orders`, `univalle_payments`).
4. Arranca en este orden, cada uno en su terminal (todos en modo watch):

```bash
npm run dev:users      # 3001  (auth)
npm run dev:catalog    # 3002  (carga el seed del catálogo la primera vez)
npm run dev:orders     # 3003
npm run dev:payments   # 3004
npm run dev:gateway    # 8080
npm run dev:frontend   # 5173 por defecto; para usar 3000: npm run dev --workspace @univalle/frontend -- --port 3000
```

Cada servicio NestJS imprime `Nest application successfully started` cuando está listo (y `GET http://localhost:300X/health` responde 200). Si el frontend corre en otro puerto,
ajusta `FRONTEND_ORIGIN` en los `.env` (CORS).

## 7. Verificación del sistema

### (a) Prueba de humo automática

Con todo levantado (Docker o local), desde **Git Bash/WSL**:

```bash
npm run smoke          # equivale a: bash scripts/smoke-test.sh
```

Variables opcionales: `API_URL` (por defecto `http://localhost:8080/api`), `SMOKE_EMAIL`, `SMOKE_PASSWORD`,
`SMOKE_STAFF_EMAIL`. El script usa `curl` y `node` (en lugar de `jq`, que no viene en Windows). Pasos:

| # | Qué hace | Qué espera |
|---|---|---|
| 1 | Login con el STUDENT del seed | 200 y `accessToken` |
| 2 | Login con `ana@gmail.com` | 400 `INVALID_EMAIL_DOMAIN` |
| 3 | `GET /api/catalog/products` | 200 y al menos un producto con stock |
| 4 | `GET /api/internal/products` | 404: las rutas internas no se exponen |
| 5 | Vacía el carrito y agrega 1 unidad | 200 |
| 6 | Checkout y vuelve a leer el producto | 201 y el stock baja en 1 |
| 7 | Paga con `4000 0000 0000 0002` | 402; el pedido sigue `PENDING_PAYMENT` |
| 8 | Paga con `4242 4242 4242 4242` | 201 `APPROVED`; el pedido queda `PAID` |
| 9 | Paga otra vez el mismo pedido | 409 `ORDER_ALREADY_PAID` |
| 10 | Cancela el pedido pagado | 409 `INVALID_ORDER_STATE` |
| 11 | Crea otro pedido y lo cancela | 200 y el stock vuelve al valor anterior |
| 12 | `GET /api/payments/methods` | 200 |
| 13 | STAFF crea un producto (y lo borra); STUDENT intenta crear | 201 / 403 |
| 14 | Checkout con el carrito vacío | 409 `EMPTY_CART` |

Salida esperada al final: `Smoke test OK: 14 pasos verificados.` Si un paso falla, el script se detiene con
`✘ PASO N FALLÓ`, el motivo y el inicio de la respuesta.

### (b) Recorrido manual en la interfaz

1. Abre <http://localhost:3000>, inicia sesión con `ana.gomez@correounivalle.edu.co`.
2. **Catálogo**: filtra por categoría (Ropa, Papelería, Accesorios), busca por texto, ordena por precio.
3. **Detalle**: abre un producto; revisa galería, stock y el selector de cantidad. *Agregar al carrito*.
4. **Carrito** (icono de la bolsa; el número es el carrito real): cambia cantidades, *Confirmar pedido*.
5. **Pago** (`/pago/:id`): verás el aviso negro *PASARELA SIMULADA*. Abre *Ver tarjetas de prueba*, usa
   `4242 4242 4242 4242`, vencimiento futuro (`12/30`) y CVV `123`. *Pagar*.
6. **Pedidos** (`/pedidos`): el pedido aparece con la insignia **Pagado** (fondo negro). Ábrelo para ver la referencia `PAY-…`.
7. **Panel admin**: cierra sesión, entra con `marta.diaz@correounivalle.edu.co` (STAFF) y abre **Admin** en el encabezado
   (`/admin/catalogo`). Crea un producto, usa «Inventario» para sumar unidades, sube una imagen PNG/JPG y desactívalo
   (pide confirmación). Con un STUDENT, `/admin/catalogo` redirige al inicio y el enlace no aparece.

## 8. Cómo probar la pasarela simulada

| Tarjeta (Visa/Mastercard de prueba) | Resultado | HTTP | Código |
|---|---|---|---|
| `4242 4242 4242 4242` | Aprobado | 201 | — |
| `5555 5555 5555 4444` | Aprobado | 201 | — |
| `4000 0000 0000 0002` | Rechazado | 402 | `CARD_DECLINED` |
| `4000 0000 0000 9995` | Rechazado | 402 | `INSUFFICIENT_FUNDS` |
| `4000 0000 0000 0119` | Error de la pasarela | 503 | `PAYMENT_GATEWAY_ERROR` (`PROCESSING_ERROR`) |
| Cualquier otra Visa/Mastercard que pase Luhn | Aprobado | 201 | — |

| Banco PSE de prueba | Resultado |
|---|---|
| `BANCO_APROBADO` — Banco de pruebas — aprobado | Aprobado (201) |
| `BANCO_RECHAZADO` — Banco de pruebas — rechazado | Rechazado (402) |
| `BANCO_ERROR` — Banco de pruebas — con error | Error de pasarela (503) |

Cualquier vencimiento futuro y CVV de 3 dígitos sirven. La latencia simulada es `SIMULATED_LATENCY_MS` (800 ms).

- **Reproducir un rechazo**: paga con `4000 0000 0000 0002`. La UI muestra *Pago rechazado* y el pedido sigue pendiente; puedes reintentar.
- **Reproducir un error de pasarela**: paga con `4000 0000 0000 0119` o `BANCO_ERROR`. La UI muestra *No se pudo procesar el pago… Tu pedido sigue pendiente*.
- **Reproducir un reembolso automático (compensación)**: el pago se aprueba pero orders-service no puede marcarlo como pagado. Con Docker:
  `docker compose stop orders-service` justo después de abrir la pantalla de pago (o, sin Docker, detén `npm run dev:orders`) y paga con `4242…`.
  payments-service guarda el pago, no logra `mark-paid` y lo pasa a `REFUNDED`; la respuesta es 503 `ORDERS_UNAVAILABLE`.
  Vuelve a levantar orders-service y el pedido seguirá `PENDING_PAYMENT`. (Las pruebas automáticas cubren este caso en
  `services/payments-service/src/application/use-cases/payments.use-cases.spec.ts`.)
- **Anti doble cobro**: un pedido solo puede tener un pago `APPROVED` (índice único parcial en `payments-db`); el segundo intento da 409.

## 9. Cómo se conectan los microservicios

```mermaid
flowchart LR
  B[Navegador] -->|:3000| FE[frontend nginx]
  B -->|/api/* :8080 + Bearer JWT| GW[api-gateway]
  GW -->|/auth/*| US[users-service :3001]
  GW -->|/catalog/*| CS[catalog-service :3002]
  GW -->|/orders/*| OS[orders-service :3003]
  GW -->|/payments/*| PS[payments-service :3004]
  OS -->|/internal/products, /internal/inventory/* + X-Internal-Key| CS
  PS -->|/internal/orders/:id, mark-paid + X-Internal-Key| OS
  US --- UDB[(users-db)]
  CS --- CDB[(catalog-db)]
  OS --- ODB[(orders-db)]
  PS --- PDB[(payments-db)]
```

Las dependencias van en una sola dirección: **payments → orders → catalog**. Nunca al revés (no hay ciclos).

| Origen → destino | Protocolo / ruta | Autenticación | Para qué |
|---|---|---|---|
| Navegador → api-gateway | HTTP `/api/*` | Bearer JWT (salvo `POST /api/auth/login` y `GET /api/catalog/uploads/*`) | Única entrada pública |
| api-gateway → users-service | `/auth/login`, `/auth/me` | reenvía el Bearer | Login y usuario actual |
| api-gateway → catalog-service | `/catalog/*` | reenvía el Bearer | Catálogo, categorías, imágenes, gestión STAFF |
| api-gateway → orders-service | `/orders/*` | reenvía el Bearer | Carrito, checkout, pedidos |
| api-gateway → payments-service | `/payments/*` | reenvía el Bearer | Pagos y métodos |
| orders → catalog | `GET /internal/products?ids=` | `X-Internal-Key` | Precio, estado y stock vigentes |
| orders → catalog | `POST /internal/inventory/reserve` · `/release` | `X-Internal-Key` | Reservar / liberar stock (idempotente por `reservationId`) |
| payments → orders | `GET /internal/orders/:id` | `X-Internal-Key` | Leer monto y estado del pedido |
| payments → orders | `POST /internal/orders/:id/mark-paid` | `X-Internal-Key` | Marcar el pedido como `PAID` |

### Secuencia 1: login → token → uso del token

1. `LoginPage` (`frontend/src/app/App.tsx`) llama `signIn` de `AuthContext.tsx` → `POST /api/auth/login`.
2. `api-gateway/src/auth-proxy.controller.ts` (ruta pública según `routes.config.ts → isPublicRoute`) reenvía con `proxy.ts → forwardRequest` a users-service.
3. `users-service/.../auth.controller.ts` → `LoginUseCase` valida el dominio (`email.vo.ts`), la contraseña (`bcrypt-password-hasher.ts`) y firma el JWT (`jwt-token.service.ts`).
4. El frontend guarda el token en `sessionStorage` (`shared/api-client.ts` lo agrega como `Authorization: Bearer` en cada petición).
5. En cada petición protegida, `api-gateway/src/gateway-auth.guard.ts` verifica la firma con `JWT_SECRET`; los servicios lo verifican de nuevo con su `security/*.guards.ts` (defensa en profundidad). Un 401 hace que `api-client.ts` cierre la sesión y vuelva a `/login`.

### Secuencia 2: listar catálogo

`HomePage` (App.tsx) → `http-catalog.repository.ts → list()` → `GET /api/catalog/products?page&limit&query&categoryId&sort` →
gateway `services-proxy.controller.ts` → catalog `catalog.controllers.ts (ProductsController)` → `ListProductsUseCase` →
`ProductRepository` (puerto) → `MongoProductRepository` → `catalog-db`. Las imágenes se piden a `GET /api/catalog/uploads/<archivo>`
(ruta pública) y `ProductPhoto.tsx` las muestra.

### Secuencia 3: agregar al carrito

`ProductCard`/`ProductPage` → `CartContext.add` → `http-cart.repository.ts` → `POST /api/orders/cart/items` → orders
`CartController` → `AddItemToCartUseCase` → `CatalogGateway` (puerto) → `http-catalog.gateway.ts` → `GET /internal/products?ids=…`
con `X-Internal-Key` → catalog `InternalController` valida la clave (`InternalKeyGuard`). Si el producto no existe, está inactivo
o no hay stock, el caso de uso responde 404/409 y la UI muestra el mensaje en español. El carrito se guarda en `orders-db` (`_id = userId`).

### Secuencia 4: checkout y su compensación

`CartPage → httpOrdersRepository.checkout()` → `POST /api/orders/checkout` → `CheckoutUseCase` (saga):
1. Carga el carrito (vacío → 409 `EMPTY_CART`).
2. Consulta precios y stock vigentes en catalog (`GET /internal/products`).
3. Genera el id del pedido y lo usa como `reservationId`.
4. `POST /internal/inventory/reserve` → catalog `ReserveInventoryUseCase` descuenta stock todo-o-nada.
5. Guarda el pedido `PENDING_PAYMENT` en `orders-db`. **Si falla → compensación**: `POST /internal/inventory/release` con el mismo `reservationId` y se relanza el error.
6. Vacía el carrito. La UI navega a `/pago/:orderId`.

### Secuencia 5: pago simulado y su compensación

`PaymentPage.tsx` → `http-payment.repository.ts → pay()` → `POST /api/payments` → payments `PaymentsController` (limitado por
`PaymentRateLimitGuard`) → `ProcessPaymentUseCase`:
1. `http-orders.gateway.ts → GET /internal/orders/:id`: verifica dueño y estado `PENDING_PAYMENT`; el **monto lo define Pedidos**.
2. `SimulatedPaymentProcessor.charge` decide el resultado (sección 8).
3. Rechazado/error → guarda el intento y responde 402/503. Aprobado → guarda el pago `APPROVED` (índice único parcial por `orderId`).
4. `POST /internal/orders/:id/mark-paid` → orders `MarkOrderPaidUseCase` → pedido `PAID` con `paymentReference`.
5. **Compensación**: si `mark-paid` falla, `processor.refund()` y el pago pasa a `REFUNDED`; se responde 503 `ORDERS_UNAVAILABLE`.

### Secuencia 6: cancelar pedido

`OrderDetailPage` (modal de confirmación) → `POST /api/orders/:id/cancel` → `CancelOrderUseCase`: solo `PENDING_PAYMENT`
(si no, 409 `INVALID_ORDER_STATE`) → `POST /internal/inventory/release` (devuelve el stock) → pedido `CANCELLED`.

### Secuencia 7: subida de imagen por STAFF

`POST /api/catalog/products/:id/images` (multipart, campo `file`, con token de STAFF) → el Gateway reenvía el cuerpo binario
sin tocarlo (`proxy.ts`, máximo 10 MB) → catalog `ProductsController` (`@Roles('STAFF')`, multer) → `UploadProductImageUseCase`
valida tipo y tamaño (`MAX_IMAGE_MB`) → `DiskImageStorage` guarda en `UPLOADS_DIR` (volumen `catalog-uploads`) → la URL
pública `/api/catalog/uploads/<archivo>` queda en `imageUrls` del producto.

### Qué pasa si un servicio cae

| Cae | Efecto | Lo que ve el usuario |
|---|---|---|
| users-service | No hay login nuevo (503 desde el Gateway); los tokens vigentes siguen sirviendo | «Servicio no disponible, intenta de nuevo» en el login |
| catalog-service | Catálogo 503; agregar al carrito y checkout → 503 `CATALOG_UNAVAILABLE` (orders reintenta 1 vez) | Mensaje de servicio no disponible; el carrito no se pierde |
| orders-service | Carrito/pedidos 503; payments → 503 `ORDERS_UNAVAILABLE` (con reembolso si ya cobró) | «No se pudo procesar el pago… Tu pedido sigue pendiente» |
| payments-service | Solo el pago falla (503) | El pedido sigue pendiente y se puede pagar después |
| api-gateway | Nada responde | «Servicio no disponible, intenta de nuevo» |

### Por qué `/internal/*` no pasa por el Gateway

Las rutas internas mueven stock y marcan pedidos como pagados: si fueran públicas, cualquiera con un token podría
«pagar» un pedido sin pagar. Por eso:

1. El Gateway **no tiene** esas rutas en `routes.config.ts` y `InternalRoutesController` responde 404 a `/api/internal/*` (hasta con token).
2. catalog/orders/payments **no publican puertos** en Docker: solo se alcanzan desde la red interna.
3. Cada endpoint interno exige la cabecera `X-Internal-Key`, comparada en tiempo constante (`timingSafeEqual`) con
   `INTERNAL_API_KEY` en `InternalKeyGuard`. Clave ausente o distinta → 403.

## 10. Explicación archivo por archivo

Además del código: `docker-compose.yml` ensambla los 10 contenedores (sección 5); cada `Dockerfile` tiene dos etapas
(**build**: `npm ci` del workspace con el `package-lock.json` de la raíz y `nest build`/`vite build`; **runtime**: solo
`node_modules` + `dist`, usuario `node` sin privilegios; el del frontend sirve `dist` con nginx); cada `.env.example` documenta
sus variables (sección 4). En cada servicio NestJS, `main.ts` arranca la app y `*.module.ts` **ensambla**: une cada puerto
(token `Symbol`) con su adaptador (`useExisting`) y crea los casos de uso con `useFactory`.

Las tablas se generan a partir del comentario guía de cada archivo (`PROPÓSITO` / `CAPA` / `SE CONECTA CON`).

### services/users-service

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/app.module.ts` | Frameworks (ensamblado) | Módulo raíz: ConfigModule, MongooseModule, ThrottlerModule y AuthModule. | Lo carga main.ts. |
| `src/application/ports/auth.ports.ts` | Application (puertos) | Interfaces y tokens: UserRepository, PasswordHasher, TokenService. | Los implementa infrastructure/*; los usan los casos de uso. |
| `src/application/use-cases/get-current-user.use-case.ts` | Application (Use Cases) | Devuelve el usuario del token (GET /auth/me). | Usa UserRepository. Lo invoca AuthController. |
| `src/application/use-cases/login.use-case.ts` | Application (Use Cases) | Inicia sesión: valida dominio institucional, verifica la contraseña y emite el JWT { accessToken, expiresIn, user }. | Usa UserRepository, PasswordHasher, TokenService. Lo invoca AuthController. |
| `src/auth.module.ts` | Frameworks (ensamblado) | Une puertos con adaptadores: UserRepository→MongoUserRepository, PasswordHasher→Bcrypt, TokenService→JWT; registra casos de uso, controladores y seed. | Lo importa AppModule. |
| `src/configure-app.ts` | Frameworks | Configuración HTTP común (helmet, CORS, ValidationPipe, filtro de errores); se reutiliza en los E2E. | La usan main.ts y test/*.e2e-spec.ts. |
| `src/domain/entities/user.entity.ts` | Domain (Entities) | Usuario con rol STUDENT/TEACHER/STAFF y estado activo. | Lo usan los casos de uso y el repositorio. |
| `src/domain/errors/auth.errors.ts` | Domain | Errores de negocio (INVALID_EMAIL_DOMAIN, INVALID_CREDENTIALS, …). | Los traduce a HTTP auth-exception.filter. |
| `src/domain/value-objects/email.vo.ts` | Domain (Value Objects) | Correo validado: solo @correounivalle.edu.co (por eso @gmail.com da 400). | Lo usa LoginUseCase. |
| `src/infrastructure/http/auth-exception.filter.ts` | Interface Adapters | Convierte errores de dominio en { statusCode, code, message }. | Lo registra configure-app. |
| `src/infrastructure/http/auth.controller.ts` | Interface Adapters | POST /auth/login y GET /auth/me. | Invoca LoginUseCase y GetCurrentUserUseCase; protegido por auth.guard. |
| `src/infrastructure/http/auth.guard.ts` | Interface Adapters | Verifica el Bearer JWT y pone el usuario en la petición. | Lo usa AuthController (/auth/me). |
| `src/infrastructure/http/health.controller.ts` | Interface Adapters | GET /health para Docker. | Healthcheck de docker-compose. |
| `src/infrastructure/http/login.dto.ts` | Interface Adapters | Valida el cuerpo del login con class-validator. | Lo usa AuthController. |
| `src/infrastructure/persistence/mongo-user.repository.ts` | Frameworks & Drivers | Implementa UserRepository con Mongoose. | Usa user.schema.ts; inyectado por AuthModule. |
| `src/infrastructure/persistence/user.schema.ts` | Frameworks & Drivers | Esquema Mongo de usuarios (email único). | Lo usa mongo-user.repository. |
| `src/infrastructure/security/bcrypt-password-hasher.ts` | Frameworks & Drivers | Implementa PasswordHasher con bcryptjs (BCRYPT_ROUNDS). | Lo usan LoginUseCase y el seed. |
| `src/infrastructure/security/jwt-token.service.ts` | Frameworks & Drivers | Implementa TokenService firmando el JWT con JWT_SECRET (el mismo que verifican gateway y servicios). | Lo usa LoginUseCase. |
| `src/infrastructure/security/login-attempts.ts` | Frameworks & Drivers | Cuenta intentos fallidos para frenar fuerza bruta. | Lo usa LoginUseCase/AuthController. |
| `src/infrastructure/seed/seed-users.ts` | Frameworks & Drivers | Crea los usuarios de ejemplo en desarrollo (ana.gomez, carlos.ruiz, marta.diaz). | Se ejecuta al arrancar; usa el hasher y el repositorio. |
| `src/main.ts` | Frameworks | Arranca users-service (auth) en el puerto 3001 usando configure-app. | Usa AppModule y configureApp. |

### services/api-gateway

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/app.module.ts` | Frameworks (ensamblado) | Módulo raíz del Gateway: ConfigModule, JwtModule y los controladores en orden Internal → AuthProxy → ServicesProxy → Health (el orden importa: /api/internal se bloquea primero). | Lo carga main.ts. |
| `src/auth-proxy.controller.ts` | Frameworks & Drivers (controlador del Gateway). | Reenvía /api/auth/* a users-service. Desde la Entrega 2 usa el mecanismo único de proxy (proxy.ts) con el MISMO comportamiento de la Entrega 1: login público, JWT para lo demás, 5 s de timeout y 503 AUTH_SERVICE_UNAVAILABLE (GW-01 a GW-06, GW-13). | users-service (AUTH_SERVICE_URL), gateway-auth.guard.ts, proxy.ts y routes.config.ts. |
| `src/gateway-auth.guard.ts` | Frameworks & Drivers (seguridad del Gateway). | Guard del Gateway: exige un JWT válido (con sub y role) en todo /api/*, salvo la lista blanca de routes.config.ts (GW-08): POST /api/auth/login y GET /api/catalog/uploads/*. Si falta o es inválido responde 401 SIN llamar al microservicio. (GET /health no pasa por este guard.) | users-service (firma los tokens con el mismo JWT_SECRET) y los controladores de proxy. |
| `src/health.controller.ts` | Interface Adapters | GET /health para el healthcheck de Docker. | Lo usa docker-compose (healthcheck). |
| `src/main.ts` | Frameworks | Arranca el Gateway en el puerto 8080 con helmet, CORS para el frontend y prefijo /api. | Usa AppModule. |
| `src/proxy.ts` | Frameworks & Drivers (adaptador HTTP del Gateway). | ÚNICO mecanismo de proxy del Gateway (GW-07). Reenvía la petición al microservicio conservando método, ruta, query, cabeceras y cuerpo, y devuelve tal cual el código, el tipo de contenido y el cuerpo. - JSON (ya leído por NestJS): se reenvía serializado, igual que en la Entrega 1 (GW-13). - multipart/form-data u otros: se reenvían los bytes ORIGINALES sin tocarlos (GW-10, imágenes). - Si el servicio no responde en 5 s → 503 (GW-11); la caída de uno no afecta a los demás. - Nunca registra el cuerpo (contraseñas, datos de tarjeta) en logs (GW-12). | routes.config.ts y los controladores AuthProxyController y ServicesProxyController. |
| `src/routes.config.ts` | Frameworks & Drivers (configuración del Gateway). | Tabla de enrutamiento del Gateway (GW-07): qué prefijo público va a qué microservicio, qué rutas son públicas (sin JWT, GW-08) y qué error devolver si el servicio no responde (GW-11). Las rutas /internal/* de los servicios NUNCA aparecen aquí: el Gateway no las enruta (GW-09). | proxy.ts (reenvía), gateway-auth.guard.ts (lista blanca) y los controladores de proxy. Destinos: users-service :3001, catalog-service :3002, orders-service :3003, payments-service :3004. |
| `src/services-proxy.controller.ts` | Frameworks & Drivers (controladores del Gateway). | Controladores del Gateway para la Entrega 2: - InternalRoutesController: /api/internal/* SIEMPRE responde 404 (GW-09). Se registra primero y sin guard, así ni siquiera con token se llega a un endpoint interno. - ServicesProxyController: /api/catalog/*, /api/orders/* y /api/payments/* (GW-07) con el mecanismo único de proxy. Un prefijo que no está en routes.config.ts → 404. | catalog-service, orders-service y payments-service vía proxy.ts; gateway-auth.guard.ts. |

### services/catalog-service

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/application/dto/catalog.views.ts` | application (Use Cases). | Formas de salida (DTOs de aplicación) que devuelven los casos de uso, y los mappers entidad → DTO. Así los controladores nunca exponen las entidades directamente. | casos de uso de productos, categorías e inventario; controladores HTTP (Fase 3). |
| `src/application/ports/catalog.ports.ts` | application (Use Cases). | Puertos (interfaces) que necesitan los casos de uso del catálogo, junto con sus tokens de inyección. Los casos de uso dependen SOLO de estas interfaces; las implementaciones reales (Mongo, disco, UUID) se conectan en catalog.module.ts (Fase 3), y las de prueba en test/fakes. | — |
| `src/application/use-cases/adjust-inventory.use-case.ts` | application (Use Cases). | Caso de uso «STAFF ajusta el inventario» (RF-C05): suma (delta > 0) o resta (delta < 0) unidades. Usa la operación atómica del repositorio, así que nunca deja el stock negativo ni pisa una reserva que ocurra al mismo tiempo (CA-C07). | puertos ProductRepository y CategoryRepository; lo invoca ProductsController (PATCH /catalog/products/:id/inventory). |
| `src/application/use-cases/create-category.use-case.ts` | application (Use Cases). | Caso de uso «STAFF crea una categoría» (RF-C04). No permite dos categorías con el mismo nombre, sin importar tildes ni mayúsculas (se compara por slug). | puertos CategoryRepository e IdGenerator; lo invoca CategoriesController. |
| `src/application/use-cases/create-product.use-case.ts` | application (Use Cases). El rol STAFF lo exige el RolesGuard de infraestructura (CA-C03). | Caso de uso «STAFF crea un producto» (RF-C03). Orden de validación: datos (400) → categoría existe (404) → SKU no repetido (409). | puertos ProductRepository, CategoryRepository, IdGenerator y Clock; lo invoca ProductsController (Fase 3). |
| `src/application/use-cases/deactivate-product.use-case.ts` | application (Use Cases). | Caso de uso «STAFF desactiva un producto» (borrado lógico, RF-C03). El producto deja de aparecer en el listado y de poder reservarse (CA-C08), pero los pedidos antiguos lo conservan. Repetirlo no tiene efecto adicional. | puertos ProductRepository y Clock; lo invoca ProductsController (DELETE). |
| `src/application/use-cases/get-product.use-case.ts` | application (Use Cases). | Caso de uso «ver el detalle de un producto» (RF-C02). Un producto desactivado solo lo ve STAFF; para los demás responde PRODUCT_NOT_FOUND, igual que si no existiera (CA-C02). | puertos ProductRepository y CategoryRepository; lo invoca ProductsController. |
| `src/application/use-cases/get-products-by-ids.use-case.ts` | application (Use Cases). | Caso de uso interno «consultar productos por lote» (RF-C07). Pedidos lo usa para recalcular precios y revisar stock y estado antes de agregar al carrito o hacer checkout. Incluye productos desactivados (con isActive: false) para que Pedidos pueda explicar el error. | puerto ProductRepository; lo invoca InternalController (GET /internal/products?ids=…). |
| `src/application/use-cases/list-categories.use-case.ts` | application (Use Cases). | Caso de uso «listar categorías» (RF-C04), ordenadas por nombre. Lo usan el filtro del catálogo y el panel de administración. | puerto CategoryRepository; lo invoca CategoriesController. |
| `src/application/use-cases/list-products.use-case.ts` | application (Use Cases). | Caso de uso «listar productos» con paginación, búsqueda por texto, filtro por categoría, rango de precio y orden (RF-C01). Solo STAFF puede ver productos desactivados (CA-C01, CA-C08). | puertos ProductRepository y CategoryRepository; lo invoca ProductsController. |
| `src/application/use-cases/release-inventory.use-case.ts` | application (Use Cases). | Caso de uso interno «liberar inventario» (RF-C07). Pedidos lo llama al cancelar un pedido o como compensación si el checkout falla después de reservar. - Solo repone si la reserva está RESERVED; repetirlo no cambia nada (CA-C12). - Si la reserva no existe (el checkout falló antes de crearla), responde éxito sin tocar el stock, para que la compensación de Pedidos siempre pueda reintentarse sin riesgo. | puertos ProductRepository e InventoryReservationRepository; lo invoca InternalController (POST /internal/inventory/release). |
| `src/application/use-cases/reserve-inventory.use-case.ts` | application (Use Cases). | Caso de uso interno «reservar inventario» para el checkout de Pedidos (RF-C07). - Todo o nada: si un ítem no alcanza, ningún stock cambia (CA-C10). - Idempotente por reservationId: repetir no descuenta dos veces (CA-C11). - Sin sobreventa con peticiones simultáneas, gracias al descuento atómico del repositorio (CA-C14). - Compensación: si algo falla a mitad de camino, repone lo que ya había descontado. | puertos ProductRepository, InventoryReservationRepository y Clock; lo invoca InternalController (POST /internal/inventory/reserve). |
| `src/application/use-cases/update-category.use-case.ts` | application (Use Cases). | Caso de uso «STAFF edita una categoría» (RF-C04). Al renombrarla se recalcula el slug y se verifica que no choque con otra categoría (sí puede coincidir con la suya propia). | puerto CategoryRepository; lo invoca CategoriesController. |
| `src/application/use-cases/update-product.use-case.ts` | application (Use Cases). | Caso de uso «STAFF edita un producto» (RF-C03): nombre, descripción, precio, categoría, SKU y activo/inactivo. El inventario NO se edita aquí, sino con AdjustInventoryUseCase. | puertos ProductRepository, CategoryRepository y Clock; lo invoca ProductsController. |
| `src/application/use-cases/upload-product-image.use-case.ts` | application (Use Cases). | Caso de uso «STAFF sube una imagen de producto» (RF-C06), máximo 6 por producto. El tipo (PNG/JPEG/WebP por firma real) y el tamaño (≤ 2 MB) los valida la infraestructura antes de llegar aquí (CA-C09); este caso de uso revisa el límite y guarda la URL. | puertos ProductRepository, CategoryRepository, ImageStorage y Clock; lo invoca ProductsController (POST /catalog/products/:id/images). |
| `src/catalog-core.module.ts` | Frameworks & Drivers. | Módulo central del catálogo y RAÍZ DE COMPOSICIÓN de la arquitectura hexagonal: aquí, y solo aquí, cada puerto se conecta con su adaptador real: PRODUCT_REPOSITORY → MongoProductRepository (catalog-db) CATEGORY_REPOSITORY → MongoCategoryRepository (catalog-db) RESERVATION_REPOSITORY → MongoReservationRepository (catalog-db) IMAGE_STORAGE → DiskImageStorage (volumen catalog-uploads) ID_GENERATOR / CLOCK → UuidIdGenerator / SystemClock Los casos de uso son clases puras: se crean con useFactory recibiendo esos puertos. Cambiar Mongo o el disco por otra tecnología = cambiar una línea aquí (Open/Closed). No incluye el límite de peticiones (lo agrega CatalogModule), para que las pruebas E2E puedan cargarlo: Jest no soporta @nestjs/throttler junto con NestJS 12 (mismo caso que users-service). | catalog.module.ts y test/catalog.e2e-spec.ts, MongoDB (MONGO_URI) y users-service (mismo JWT_SECRET). |
| `src/catalog.module.ts` | Frameworks & Drivers. | Módulo raíz que arranca en producción: todo el catálogo (CatalogCoreModule) más el límite global de peticiones por cliente (protección básica contra abuso). | main.ts (arranque) y catalog-core.module.ts (puertos, adaptadores y casos de uso). |
| `src/configure-app.ts` | Frameworks & Drivers. | Configuración HTTP común del catálogo. Está separada de main.ts para que las pruebas E2E usen exactamente la misma configuración que producción (igual que en users-service). - helmet: cabeceras de seguridad (permitiendo que el frontend cargue las imágenes). - CORS: solo el origen del frontend. - ValidationPipe estricto: rechaza campos no permitidos con 400 y detalle. - Filtro de errores con el formato { statusCode, code, message, details? }. - Archivos estáticos: sirve las imágenes subidas en /catalog/uploads (sin librerías extra). | main.ts y test/catalog.e2e-spec.ts. |
| `src/domain/entities/category.entity.ts` | domain (Entities). | Entidad Categoría (Ropa, Papelería, Accesorios…). Calcula su slug a partir del nombre para usarlo en URLs y para detectar nombres repetidos sin importar tildes ni mayúsculas. | los casos de uso de categorías y de productos (que verifican que la categoría exista). |
| `src/domain/entities/inventory-reservation.entity.ts` | domain (Entities). | Registro de una reserva de inventario hecha por Pedidos durante el checkout. Su id (reservationId) es el id del pedido, lo que permite que reservar y liberar sean idempotentes: repetir la misma operación no descuenta ni repone dos veces (CA-C11, CA-C12). | ReserveInventoryUseCase y ReleaseInventoryUseCase. |
| `src/domain/entities/product.entity.ts` | domain (Entities) — TypeScript puro, sin NestJS ni Mongoose. | Entidad Producto del catálogo. Reúne sus reglas: nombre de 3 a 120 caracteres, descripción de hasta 2000, máximo 6 imágenes, precio válido (Money), SKU válido (Sku) e inventario que nunca es negativo (Stock). Desactivar es un borrado lógico. | los casos de uso de productos e inventario, y el mapper de persistencia (Fase 3), que usa toSnapshot() / restore() para guardar y reconstruir la entidad. |
| `src/domain/errors/catalog.errors.ts` | domain (Entities) — no depende de NestJS ni de HTTP. | Errores de negocio del catálogo. Cada uno lleva un código estable (SNAKE_CASE) que el frontend y los otros servicios pueden interpretar. | — |
| `src/domain/value-objects/money.vo.ts` | domain (Entities). | Value Object que representa dinero en pesos colombianos (COP) como entero positivo. Garantiza que nunca exista un precio con decimales, en cero o negativo. | Product (precio) y los casos de uso que crean o editan productos. |
| `src/domain/value-objects/sku.vo.ts` | domain (Entities). | Value Object del código de referencia del producto (SKU). Lo normaliza a mayúsculas y garantiza el formato ^[A-Z0-9-]{3,30}$. La unicidad la revisan el caso de uso y el índice de Mongo. | Product y los casos de uso CreateProduct / UpdateProduct (CA-C04). |
| `src/domain/value-objects/stock.vo.ts` | domain (Entities). | Value Object del inventario disponible de un producto. Nunca puede ser negativo: restar más de lo que hay lanza InsufficientStockError (CA-C07). | Product (stock). El descuento concurrente real lo hace el repositorio de forma atómica (Fase 3); este objeto protege la regla dentro del dominio. |
| `src/infrastructure/config/catalog.config.ts` | infrastructure (configuración). | Lee y valida las variables de entorno del catálogo AL ARRANCAR. Si falta una obligatoria, el servicio no inicia y el mensaje dice cuál falta (regla de la guía, sección 6). | ConfigModule (catalog.module.ts), que llama a validateCatalogEnv con process.env y el .env del propio servicio. En Docker los valores llegan desde docker-compose.yml. |
| `src/infrastructure/http/catalog.controllers.ts` | infrastructure (Interface Adapters). | Adaptadores de entrada HTTP del catálogo. Solo traducen HTTP ↔ casos de uso: - ProductsController → /catalog/products (público vía Gateway, con JWT; escritura solo STAFF) - CategoriesController → /catalog/categories (público vía Gateway, con JWT; escritura solo STAFF) - InternalController → /internal/* (solo orders-service, con X-Internal-Key) - HealthController → /health (healthcheck de Docker) | — |
| `src/infrastructure/http/domain-exception.filter.ts` | infrastructure (Interface Adapters). | Filtro global que convierte cualquier error en una respuesta JSON con el formato común { statusCode, code, message, details? }. Traduce los errores de dominio del catálogo a su código HTTP. Nunca devuelve el body recibido ni detalles internos. | catalog.errors.ts (errores de dominio), ValidationPipe (errores 400) y los guards (401/403). Se registra en configure-app.ts. |
| `src/infrastructure/http/dto/catalog.dto.ts` | infrastructure (Interface Adapters). | DTOs de entrada HTTP del catálogo: la forma exacta que deben tener el cuerpo y la query de cada petición. ValidationPipe los revisa antes de llegar al controlador y responde 400 con detalle si algo no cumple o si llegan campos no permitidos (CA-C05). | products.controller, categories.controller e internal.controller. |
| `src/infrastructure/persistence/mappers/catalog.mappers.ts` | infrastructure (Interface Adapters). | Mappers documento de Mongo ↔ entidad de dominio. Mantienen a Mongoose fuera del dominio: el dominio nunca ve un documento, y la base nunca recibe una entidad directamente. | catalog.schemas.ts (forma guardada) y las entidades Product, Category e InventoryReservation (forma de negocio). Los usan los repositorios Mongo. |
| `src/infrastructure/persistence/mongo-catalog.repositories.ts` | infrastructure (Interface Adapters) — implementa ProductRepository, CategoryRepository e InventoryReservationRepository. | Adaptadores de salida que implementan los repositorios del catálogo sobre MongoDB. Lo más importante es adjustStock: descuenta o suma inventario en UNA operación atómica (findOneAndUpdate con condición), lo que evita la sobreventa sin transacciones (CA-C14). | catalog-db (colecciones products, categories y reservations); los casos de uso los usan a través de los puertos, sin saber que es MongoDB. |
| `src/infrastructure/persistence/schemas/catalog.schemas.ts` | Frameworks & Drivers (esquemas Mongoose). Nunca salen de infrastructure. | Esquemas de MongoDB del catálogo: cómo se GUARDAN productos, categorías y reservas. Son distintos de las entidades de dominio; los mappers traducen entre ambos. | catalog-db (base propia del servicio) a través de los repositorios Mongo. |
| `src/infrastructure/security/catalog.guards.ts` | infrastructure (Interface Adapters). | Seguridad del catálogo (sin librería compartida entre servicios, como pide la guía): - JwtAuthGuard: exige "Authorization: Bearer <token>" emitido por users-service (CA-C06 → 401). - RolesGuard + @Roles('STAFF'): solo STAFF administra el catálogo (CA-C03 → 403). - InternalKeyGuard: protege /internal/* con la cabecera X-Internal-Key (CA-C13 → 403). - @CurrentUser(): entrega { sub, role } del token al controlador. | — |
| `src/infrastructure/seed/seed-catalog.ts` | infrastructure (seed). | Carga el catálogo de ejemplo al arrancar (RF-C08). Solo si NODE_ENV !== 'production' y de forma idempotente: si la categoría (por slug) o el producto (por SKU) ya existen, no los toca. Copia la imagen SVG de seed-assets/ a la carpeta de subidas para que se sirva igual que las demás. | los puertos ProductRepository, CategoryRepository e IdGenerator; seed-data.ts; las carpetas SEED_ASSETS_DIR (origen) y UPLOADS_DIR (destino). |
| `src/infrastructure/seed/seed-data.ts` | infrastructure (seed). | Datos de ejemplo del catálogo para desarrollo (RF-C08): 3 categorías y 12 productos de merchandising universitario con stock entre 5 y 40. Cada producto usa el SVG de seed-assets/ cuyo nombre es su SKU en minúsculas. | seed-catalog.ts (los inserta) y la carpeta seed-assets/ (imágenes). |
| `src/infrastructure/storage/disk-image-storage.ts` | infrastructure (Interface Adapters) — implementa el puerto ImageStorage. | Guarda las imágenes de productos en disco y reconoce su tipo real. - detectImageExtension: mira los primeros bytes del archivo ("firma" o magic bytes) para saber si de verdad es PNG, JPEG o WebP, sin confiar en la extensión ni en el Content-Type (CA-C09). - DiskImageStorage: escribe el archivo con un nombre aleatorio (UUID) en UPLOADS_DIR y devuelve la URL pública con la que el navegador lo pedirá a través del Gateway. | UploadProductImageUseCase (por el puerto) y el volumen Docker catalog-uploads. Para pasar a S3 bastaría otro adaptador de ImageStorage, sin tocar el caso de uso. |
| `src/infrastructure/system/system.adapters.ts` | infrastructure (Interface Adapters). | Adaptadores de los puertos IdGenerator y Clock. Existen como puertos para que las pruebas usen ids y fechas predecibles; aquí están las versiones reales. | los casos de uso que crean productos, categorías y reservas (a través de los puertos). |
| `src/main.ts` | Frameworks & Drivers. | Punto de entrada del catalog-service. Crea la aplicación NestJS sobre Express, le aplica la configuración común (seguridad, validación, errores, imágenes) y escucha en el puerto 3002. | catalog.module.ts y configure-app.ts. En Docker solo es visible dentro de la red interna (expose 3002); el navegador llega a él a través del API Gateway (/api/catalog/*). |

### services/orders-service

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/application/dto/orders.views.ts` | application (Use Cases). | Formas de salida de los casos de uso de pedidos y sus mappers entidad → DTO. Los controladores (Fase 5) devuelven estas vistas; nunca exponen las entidades directamente. | casos de uso del carrito y de pedidos; contrato de specs/05-orders-service/spec.md. |
| `src/application/ports/orders.ports.ts` | application (Use Cases). | Puertos (interfaces) que necesitan los casos de uso de pedidos, con sus tokens de inyección. El más importante es CatalogGateway: los casos de uso hablan con Catálogo a través de él SIN saber que por debajo hay HTTP, así que las pruebas usan un FakeCatalogGateway y no necesitan red. | — |
| `src/application/use-cases/add-item-to-cart.use-case.ts` | application (Use Cases). | Caso de uso «agregar un producto al carrito» (RF-O02, RF-O03). Antes de agregar consulta Catálogo para confirmar que el producto exista (404), esté activo (409) y tenga stock suficiente contando lo que ya hay en el carrito (409, CA-O04). Guarda una foto del producto (precio, nombre, imagen). | puertos CartRepository, CatalogGateway y Clock; lo invoca CartController (POST /orders/cart/items). CONEXIÓN: orders-service → catalog-service (GET /internal/products). |
| `src/application/use-cases/cancel-order.use-case.ts` | application (Use Cases). | Caso de uso «cancelar un pedido pendiente» (RF-O06). Primero libera el inventario en Catálogo y SOLO si eso funciona marca el pedido CANCELLED; si Catálogo falla, el pedido no cambia y se responde 503 para que el usuario reintente (CA-O14). Cancelar dos veces responde igual (CA-O13). | puertos OrderRepository, CatalogGateway y Clock; lo invoca OrdersController (POST /orders/:id/cancel). CONEXIÓN: orders-service → catalog-service (POST /internal/inventory/release). |
| `src/application/use-cases/checkout.use-case.ts` | application (Use Cases). | Caso de uso «confirmar el pedido» (checkout, RF-O04). Es una SAGA: coordina pasos en dos servicios (Pedidos y Catálogo) sin transacción distribuida, y si algo falla a mitad de camino deshace lo hecho (compensación): 1. Cargar el carrito (vacío → EMPTY_CART). 2. Consultar precios, estado y stock vigentes en Catálogo (nunca se confía en el precio del carrito). 3. Generar el id del pedido y usarlo como id de la reserva (así reservar es idempotente). 4. Reservar inventario en Catálogo. 5. Guardar el pedido PENDING_PAYMENT. Si falla → liberar la reserva (compensación) y relanzar. 6. Vaciar el carrito. | puertos CartRepository, OrderRepository, CatalogGateway, IdGenerator y Clock; lo invoca OrdersController (POST /orders/checkout). |
| `src/application/use-cases/clear-cart.use-case.ts` | application (Use Cases). | Caso de uso «vaciar el carrito» (RF-O02). Es idempotente. El frontend pide confirmación antes de llamarlo. | puerto CartRepository; lo invoca CartController (DELETE /orders/cart). |
| `src/application/use-cases/get-cart.use-case.ts` | application (Use Cases). | Caso de uso «ver mi carrito» (RF-O01). Si el usuario todavía no tiene carrito, devuelve uno vacío (CA-O01). No llama a Catálogo, así que funciona aunque Catálogo esté caído (CA-O10). | puerto CartRepository; lo invoca CartController (GET /orders/cart). |
| `src/application/use-cases/get-order-for-payment.use-case.ts` | application (Use Cases). | Caso de uso interno «consultar un pedido antes de cobrar» (RF-O08). Pagos lo usa para saber el dueño, el total (el monto SIEMPRE sale de aquí, nunca del cliente) y el estado (CA-O16). | puerto OrderRepository; lo invoca InternalController (GET /internal/orders/:id). |
| `src/application/use-cases/get-order.use-case.ts` | application (Use Cases). | Caso de uso «ver el detalle de un pedido propio» (RF-O05). Si el pedido es de otro usuario responde ORDER_NOT_FOUND, igual que si no existiera, para no revelar pedidos ajenos (CA-O06, CA-O12). | puerto OrderRepository; lo invoca OrdersController (GET /orders/:id). |
| `src/application/use-cases/list-orders.use-case.ts` | application (Use Cases). | Caso de uso «mi historial de pedidos» (RF-O05): solo los pedidos del usuario del token, paginados y del más nuevo al más antiguo (CA-O12). | puerto OrderRepository; lo invoca OrdersController (GET /orders). |
| `src/application/use-cases/mark-order-paid.use-case.ts` | application (Use Cases). | Caso de uso interno «marcar el pedido como pagado» (RF-O07). Es la ÚNICA forma de que un pedido llegue a PAID: no existe un endpoint público para esto. Repetirlo con el mismo paymentId es idempotente (CA-O17); un pedido cancelado o pagado con otro pago responde 409 (CA-O18). | puertos OrderRepository y Clock; lo invoca InternalController (POST /internal/orders/:id/mark-paid). CONEXIÓN: payments-service → orders-service, con X-Internal-Key. |
| `src/application/use-cases/remove-cart-item.use-case.ts` | application (Use Cases). | Caso de uso «quitar un producto del carrito» (RF-O02). Es idempotente: si el producto ya no estaba, responde el carrito tal como está. No necesita a Catálogo. | puertos CartRepository y Clock; lo invoca CartController (DELETE /orders/cart/items/:productId). |
| `src/application/use-cases/update-cart-item.use-case.ts` | application (Use Cases). | Caso de uso «cambiar la cantidad de un producto del carrito» (RF-O02). Revisa en Catálogo que el producto siga activo y que el stock alcance para la nueva cantidad (CA-O04). | puertos CartRepository, CatalogGateway y Clock; lo invoca CartController (PATCH /orders/cart/items/:productId). CONEXIÓN: orders-service → catalog-service. |
| `src/configure-app.ts` | Frameworks & Drivers. | Configuración HTTP común de pedidos (helmet, CORS, ValidationPipe estricto y filtro de errores). Separada de main.ts para que las E2E usen exactamente la misma configuración. | main.ts y test/orders.e2e-spec.ts. |
| `src/domain/entities/cart-item.entity.ts` | domain (Entities). | Línea del carrito: una "foto" del producto (SKU, nombre, precio e imagen) tomada al momento de agregarlo, más la cantidad (1 a 10). En el checkout el precio se vuelve a consultar en Catálogo: esta foto solo sirve para mostrar el carrito. | Cart (la contiene) y los casos de uso del carrito. |
| `src/domain/entities/cart.entity.ts` | domain (Entities). | Entidad Carrito. Hay uno por usuario (identificado por el sub del JWT). Reglas: máximo 20 productos distintos, cantidad por línea de 1 a 10, y agregar un producto que ya está suma las cantidades con tope 10 (CA-O02). | los casos de uso del carrito y Checkout; el repositorio Mongo lo guarda con toSnapshot() y lo reconstruye con restore() (Fase 5). |
| `src/domain/entities/order.entity.ts` | domain (Entities). | Entidad Pedido. Guarda una instantánea de los productos con los precios del momento del checkout, calcula subtotales y total, y controla su ciclo de vida: PENDING_PAYMENT → PAID (markPaid, idempotente con el mismo paymentId) o → CANCELLED (cancel, idempotente). | Checkout, CancelOrder y MarkOrderPaid (casos de uso); el repositorio Mongo (Fase 5). |
| `src/domain/errors/orders.errors.ts` | domain (Entities) — no depende de NestJS ni de HTTP. | Errores de negocio de pedidos, cada uno con un código estable (SNAKE_CASE) que el frontend y payments-service pueden interpretar. | entidades, casos de uso y el adaptador HttpCatalogGateway (Fase 5), que traduce los errores de Catálogo a estos. El filtro de infraestructura los convierte en respuestas HTTP. |
| `src/domain/value-objects/money.vo.ts` | domain (Entities). | Value Object de dinero en pesos colombianos (COP) como entero positivo. Es una copia propia de este servicio: los microservicios no comparten código (regla de la guía). | CartItem (precio unitario) y Order (subtotales y total). |
| `src/domain/value-objects/order-number.vo.ts` | domain (Entities). | Value Object del número de pedido que ve el usuario: "UV-" + 8 caracteres alfanuméricos en mayúscula (por ejemplo UV-7K3Q9XZA). El valor aleatorio lo genera el puerto IdGenerator. | Order y el adaptador UuidIdGenerator (Fase 5). |
| `src/domain/value-objects/order-status.vo.ts` | domain (Entities). | Estados posibles de un pedido y las únicas transiciones permitidas: PENDING_PAYMENT → PAID (solo lo activa payments-service por el endpoint interno) PENDING_PAYMENT → CANCELLED | Order, que usa canTransition() antes de cambiar de estado. |
| `src/infrastructure/clients/http-catalog.gateway.ts` | infrastructure (Interface Adapters) — implementa el puerto CatalogGateway. | Cliente HTTP que le permite a Pedidos hablar con Catálogo (consultar precios, reservar y liberar inventario). | — |
| `src/infrastructure/config/orders.config.ts` | infrastructure (configuración). | Lee y valida las variables de entorno de pedidos AL ARRANCAR. Si falta una obligatoria, el servicio no inicia y el mensaje dice cuál (regla de la guía, sección 6). | ConfigModule (orders-core.module.ts). En Docker los valores llegan de docker-compose.yml. |
| `src/infrastructure/http/domain-exception.filter.ts` | infrastructure (Interface Adapters). | Filtro global que convierte cualquier error en { statusCode, code, message, details? }. Traduce los errores de dominio de pedidos a su código HTTP. Nunca devuelve el body recibido. | orders.errors.ts, ValidationPipe y los guards. Se registra en configure-app.ts. |
| `src/infrastructure/http/dto/orders.dto.ts` | infrastructure (Interface Adapters). | DTOs de entrada HTTP de pedidos. ValidationPipe los revisa antes de llegar al controlador: cantidades no enteras, en 0 o negativas → 400 (CA-O05); campos no permitidos (por ejemplo un userId o un precio enviados por el cliente) → 400. | orders.controllers.ts. |
| `src/infrastructure/http/orders.controllers.ts` | infrastructure (Interface Adapters). | Adaptadores de entrada HTTP de pedidos. Solo traducen HTTP ↔ casos de uso: - CartController → /orders/cart (público vía Gateway, con JWT) - OrdersController → /orders (público vía Gateway, con JWT) - InternalController → /internal/orders (solo payments-service, con X-Internal-Key) - HealthController → /health El usuario SIEMPRE sale del token (@CurrentUser().sub), nunca del body ni de la URL (CA-O06). | — |
| `src/infrastructure/persistence/mongo-orders.repositories.ts` | infrastructure (Interface Adapters). | Adaptadores de salida que implementan CartRepository y OrderRepository sobre MongoDB, con sus mappers documento ↔ entidad (así Mongoose nunca llega al dominio). | orders-db (colecciones carts y orders); los casos de uso los usan por los puertos. |
| `src/infrastructure/persistence/schemas/orders.schemas.ts` | Frameworks & Drivers (esquemas Mongoose). Nunca salen de infrastructure. | Esquemas de MongoDB de pedidos: cómo se GUARDAN el carrito y los pedidos. - carts: _id = userId, lo que garantiza UN carrito por usuario. - orders: _id = UUID, número de pedido único e índice (userId, createdAt desc) para el historial. | orders-db (base propia del servicio) a través de los repositorios Mongo. |
| `src/infrastructure/security/orders.guards.ts` | infrastructure (Interface Adapters). | Seguridad de pedidos (sin librería compartida entre servicios): - JwtAuthGuard: exige un token de users-service (CA-O15 → 401) y deja { sub, role } en la petición. - @CurrentUser(): entrega ese usuario. Los controladores usan SIEMPRE su sub, nunca un userId que venga en el body o la URL, así nadie ve ni modifica el carrito o los pedidos de otro (CA-O06). - InternalKeyGuard: protege /internal/* con X-Internal-Key (CA-O16 → 403). | users-service (mismo JWT_SECRET) y payments-service (envía X-Internal-Key). |
| `src/infrastructure/system/system.adapters.ts` | infrastructure (Interface Adapters). | Adaptadores de los puertos IdGenerator y Clock. - next(): UUID v4 del pedido (también es el reservationId en Catálogo). - orderNumber(): número visible UV- + 8 caracteres alfanuméricos en mayúscula, al azar. | Checkout (a través de los puertos). |
| `src/main.ts` | Frameworks & Drivers. | Punto de entrada de orders-service: crea la aplicación NestJS, aplica la configuración común y escucha en el puerto 3003 (solo red interna de Docker; el navegador entra por el Gateway en /api/orders/*). | orders.module.ts y configure-app.ts. |
| `src/orders-core.module.ts` | Frameworks & Drivers. | Módulo central de pedidos y RAÍZ DE COMPOSICIÓN: aquí cada puerto se conecta con su adaptador: CART_REPOSITORY → MongoCartRepository (orders-db) ORDER_REPOSITORY → MongoOrderRepository (orders-db) CATALOG_GATEWAY → HttpCatalogGateway (catalog-service por HTTP) ID_GENERATOR / CLOCK → UuidIdGenerator / SystemClock Los casos de uso son clases puras creadas con useFactory. Las pruebas E2E reemplazan CATALOG_GATEWAY por un catálogo simulado sin tocar nada más (inversión de dependencias). No incluye el throttler (lo agrega OrdersModule): Jest no lo soporta con NestJS 12. | orders.module.ts, test/orders.e2e-spec.ts, MongoDB, users-service (JWT) y catalog-service. |
| `src/orders.module.ts` | Frameworks & Drivers. | Módulo raíz que arranca en producción: todo pedidos (OrdersCoreModule) más el límite global de peticiones por cliente. | main.ts y orders-core.module.ts. |

### services/payments-service

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/application/dto/payments.views.ts` | application (Use Cases). | Vistas de salida de pagos (lo que los casos de uso devuelven al controlador) y los mensajes para el usuario según el resultado. Ninguna vista incluye número completo, vencimiento ni CVV. | los casos de uso de pagos y (Fase 7) PaymentsController. |
| `src/application/ports/payments.ports.ts` | application (Use Cases). | Puertos (interfaces) que necesitan los casos de uso de pagos, con sus tokens Symbol para la inyección de dependencias. Los casos de uso dependen de ESTAS abstracciones, nunca de Mongo, de fetch ni de la pasarela concreta (inversión de dependencias). | (Fase 7) MongoPaymentRepository, SimulatedPaymentProcessor, HttpOrdersGateway, UuidIdGenerator y SystemClock, que los implementan; en las pruebas, los fakes de test/fakes. |
| `src/application/use-cases/get-payment-methods.use-case.ts` | application (Use Cases). | Caso de uso GetPaymentMethods (CA-P13): métodos de pago disponibles, bancos de prueba de PSE y tarjetas de prueba, para que el frontend los muestre con el aviso de pasarela simulada. PSE_BANKS es también la lista de bancos válidos que usa ProcessPayment. | ProcessPayment (valida bankCode) y (Fase 7) GET /payments/methods. |
| `src/application/use-cases/get-payment.use-case.ts` | application (Use Cases). | Caso de uso GetPayment (CA-P12): detalle de un pago PROPIO. Si es de otro usuario responde igual que si no existiera (404), para no revelar que existe. | PaymentRepository y (Fase 7) GET /payments/:id. |
| `src/application/use-cases/list-payments-by-order.use-case.ts` | application (Use Cases). | Caso de uso ListPaymentsByOrder (CA-P12): intentos de pago de un pedido, SOLO los del usuario del token, del más nuevo al más antiguo. Un pedido ajeno devuelve una lista vacía. | PaymentRepository y (Fase 7) GET /payments/order/:orderId. |
| `src/application/use-cases/process-payment.use-case.ts` | application (Use Cases). | Caso de uso ProcessPayment: paga un pedido propio con tarjeta o PSE simulados. Es una SAGA con compensación: 1. Valida los datos (sin red ni base de datos si algo falla → 400). 2. Consulta el pedido a Pedidos; el monto SIEMPRE es el total del pedido, nunca lo manda el cliente. 3. Cobra en la pasarela simulada. Rechazado → 402; error → 503 (el intento queda guardado). 4. Aprobado → guarda primero el pago (el índice único impide un segundo aprobado → reembolso + 409). 5. Pide a Pedidos marcar el pedido PAID. Si no puede → REEMBOLSO simulado automático + error. | los puertos PaymentRepository, PaymentProcessor, OrdersGateway, IdGenerator y Clock, y (Fase 7) POST /payments. |
| `src/configure-app.ts` | Frameworks & Drivers. | Configuración HTTP común de pagos (logger seguro, helmet, CORS, ValidationPipe estricto y filtro de errores). Separada de main.ts para que las E2E usen exactamente la misma configuración. | main.ts y test/payments.e2e-spec.ts. |
| `src/domain/entities/payment.entity.ts` | domain (Entities). | Entidad Payment: un INTENTO de pago de un pedido con su resultado. Solo guarda datos seguros de la tarjeta (marca y últimos 4 dígitos): nunca el número completo, el vencimiento, el CVV ni el titular. Cada intento (aprobado, rechazado o con error) queda registrado. | ProcessPayment (la crea y la reembolsa), los repositorios (toSnapshot/restore) y las vistas. |
| `src/domain/errors/payments.errors.ts` | domain (Entities) — no depende de NestJS ni de HTTP. | Errores de negocio de pagos, cada uno con un código estable (SNAKE_CASE) que el frontend interpreta. Los mensajes nunca incluyen datos de la tarjeta. | value objects, la entidad Payment, los casos de uso y (Fase 7) el filtro HTTP, que convierte cada código en su estado HTTP (402, 404, 409, 503…). |
| `src/domain/value-objects/card-expiry.vo.ts` | domain (Entities). | Value Object del vencimiento de la tarjeta: mes 1–12, año de 2 o 4 dígitos, y que no esté vencida (la tarjeta vale hasta el último día de ese mes). Se valida y se descarta: nunca se guarda. | ProcessPayment, que le pasa la fecha actual del puerto Clock. |
| `src/domain/value-objects/card-number.vo.ts` | domain (Entities). | Value Object del número de tarjeta. Quita espacios y guiones, exige 13 a 19 dígitos, valida el algoritmo de Luhn y acepta solo VISA (empieza en 4) y MASTERCARD (51–55 o 2221–2720). Expone brand y last4. El número completo vive SOLO en memoria: nunca se persiste ni se registra, y toString/toJSON devuelven la versión enmascarada por si alguien lo imprime por error. | ProcessPayment (validación) y la pasarela simulada (compara con las tarjetas de prueba). |
| `src/domain/value-objects/cvv.vo.ts` | domain (Entities). | Value Object del código de seguridad (CVV): exactamente 3 dígitos. Solo se valida; su valor no se expone ni se guarda nunca (por eso esta clase no tiene getters). | ProcessPayment. |
| `src/domain/value-objects/money.vo.ts` | domain (Entities). | Value Object de dinero en pesos colombianos (COP) como entero positivo. Copia propia de este servicio: los microservicios no comparten código (regla de la guía). | Payment (monto, que SIEMPRE viene del total del pedido, nunca del cliente). |
| `src/domain/value-objects/payment-status.vo.ts` | domain (Entities). | Estados y métodos de un pago, y la regla de transición: la ÚNICA permitida es APPROVED → REFUNDED (reembolso simulado automático cuando Pedidos no pudo marcar el pedido). | la entidad Payment. |
| `src/infrastructure/clients/http-orders.gateway.ts` | infrastructure (Interface Adapters) — implementa el puerto OrdersGateway. | Cliente HTTP con el que Pagos habla con Pedidos: consultar el pedido a pagar y marcarlo PAID. | — |
| `src/infrastructure/config/payments.config.ts` | infrastructure (configuración). | Lee y valida las variables de entorno de pagos AL ARRANCAR. Si falta una obligatoria, el servicio no inicia y el mensaje dice cuál (regla de la guía, sección 6). | ConfigModule (payments-core.module.ts). En Docker los valores llegan de docker-compose.yml. |
| `src/infrastructure/http/domain-exception.filter.ts` | infrastructure (Interface Adapters). | Filtro global que convierte cualquier error en { statusCode, code, message, details? }. Traduce los errores de dominio de pagos a su código HTTP (402, 404, 409, 503…). NUNCA devuelve ni registra el body recibido (podría tener datos de tarjeta, CA-P15). | payments.errors.ts, ValidationPipe y los guards. Se registra en configure-app.ts. |
| `src/infrastructure/http/dto/payments.dto.ts` | infrastructure (Interface Adapters). | DTO de entrada de POST /payments. ValidationPipe revisa la FORMA (tipos y campos permitidos): un campo extra como amount → 400 (CA-P08). Las reglas de negocio de la tarjeta (Luhn, marca, vencimiento, CVV) las valida el dominio en ProcessPayment, que devuelve códigos claros por campo. Este DTO nunca se registra en logs ni se devuelve en errores. | payments.controller.ts. |
| `src/infrastructure/http/payments.controller.ts` | infrastructure (Interface Adapters). | Adaptador de entrada HTTP de pagos. Solo traduce HTTP ↔ casos de uso. El usuario SIEMPRE sale del token (@CurrentUser().sub). El body de POST /payments nunca se registra. Rutas fijas (methods, order/:orderId) declaradas ANTES que :id. | api-gateway, que reenvía /api/payments/* a /payments/* (Fase 8), y los casos de uso. |
| `src/infrastructure/persistence/mongo-payment.repository.ts` | infrastructure (Interface Adapters). | Adaptador de salida que implementa PaymentRepository sobre MongoDB, con su mapper documento ↔ entidad. Traduce el choque con el índice único parcial (error 11000 de MongoDB) a DuplicateApprovedPaymentError, para que ProcessPayment reembolse y responda 409. | payments-db (colección payments); los casos de uso lo usan por el puerto. |
| `src/infrastructure/persistence/schemas/payment.schema.ts` | Frameworks & Drivers (esquema Mongoose). Nunca sale de infrastructure. | Esquema de MongoDB de los pagos: cómo se GUARDA cada intento. A propósito NO tiene campos para el número completo, el vencimiento, el CVV ni el titular de la tarjeta (RF-P07). El índice ÚNICO PARCIAL { orderId } donde status = APPROVED garantiza, en la propia base de datos, un solo pago aprobado por pedido aunque lleguen dos peticiones al mismo tiempo (RF-P08, CA-P09). | payments-db (base propia del servicio) a través de MongoPaymentRepository. |
| `src/infrastructure/processor/simulated-payment.processor.ts` | infrastructure (Interface Adapters) — implementa el puerto PaymentProcessor. | Pasarela de pagos SIMULADA (proyecto académico): no mueve dinero ni se conecta a bancos. Decide el resultado de forma determinística con las tablas de tarjetas y bancos de prueba de la spec, espera SIMULATED_LATENCY_MS para que el frontend muestre «procesando» y genera un código de autorización de 6 dígitos. El reembolso simulado siempre tiene éxito. | ProcessPayment (a través del puerto). Una pasarela real se cambiaría solo aquí. |
| `src/infrastructure/security/payments.guards.ts` | infrastructure (Interface Adapters). | Seguridad de pagos (sin librería compartida entre servicios): - JwtAuthGuard: exige un token de users-service (CA-P14 → 401) y deja { sub, role } en la petición. - @CurrentUser(): entrega ese usuario; el controlador usa SIEMPRE su sub (nadie paga ni ve pagos ajenos). - PaymentRateLimitGuard: máximo 10 POST /payments por minuto por IP (CA-P14 → 429). Es un guard propio y no @nestjs/throttler porque esa librería no carga en Jest con NestJS 12 (ver docs/baseline.md) y este límite SÍ debe probarse en las E2E. | users-service (mismo JWT_SECRET) y api-gateway, que envía la IP real en X-Forwarded-For. |
| `src/infrastructure/system/safe-logger.ts` | infrastructure (system). | Logger seguro de pagos (RF-P07, CA-P15). Antes de escribir CUALQUIER log reemplaza: - toda secuencia de 13 a 19 dígitos (aunque tenga espacios o guiones) → "[TARJETA OCULTA]"; - cualquier campo cvv / expMonth / expYear / number en texto tipo JSON → "[OCULTO]". Se instala como logger de toda la aplicación, así también protege los logs de NestJS y de librerías. | main.ts (app.useLogger) y el filtro de errores, que registra fallos inesperados. |
| `src/infrastructure/system/system.adapters.ts` | infrastructure (Interface Adapters). | Adaptadores de los puertos IdGenerator y Clock. - next(): UUID v4 del pago. - reference(): referencia visible PAY- + 8 caracteres alfanuméricos en mayúscula, al azar. | ProcessPayment (a través de los puertos). |
| `src/main.ts` | Frameworks & Drivers. | Punto de entrada de payments-service: crea la aplicación NestJS con el logger seguro desde el primer mensaje, aplica la configuración común y escucha en el puerto 3004 (solo red interna de Docker; el navegador entra por el Gateway en /api/payments/*). | payments.module.ts, configure-app.ts y safe-logger.ts. |
| `src/payments-core.module.ts` | Frameworks & Drivers. | Módulo central de pagos y RAÍZ DE COMPOSICIÓN: aquí cada puerto se conecta con su adaptador: PAYMENT_REPOSITORY → MongoPaymentRepository (payments-db) PAYMENT_PROCESSOR → SimulatedPaymentProcessor (pasarela simulada) ORDERS_GATEWAY → HttpOrdersGateway (orders-service por HTTP) ID_GENERATOR / CLOCK → UuidIdGenerator / SystemClock Los casos de uso son clases puras creadas con useFactory. Las pruebas E2E reemplazan ORDERS_GATEWAY por un Pedidos simulado sin tocar nada más. No incluye @nestjs/throttler (Jest no lo soporta con NestJS 12): el límite de POST /payments lo pone PaymentRateLimitGuard y el global lo agrega PaymentsModule. | payments.module.ts, test/payments.e2e-spec.ts, MongoDB, users-service (JWT) y orders-service. |
| `src/payments.module.ts` | Frameworks & Drivers. | Módulo raíz que arranca en producción: todo pagos (PaymentsCoreModule) más el límite global de peticiones por cliente. El límite más estricto de POST /payments (10/min por IP) lo pone PaymentRateLimitGuard dentro del core. | main.ts y payments-core.module.ts. |

### frontend

| Ruta (desde la carpeta del servicio) | Capa | Para qué sirve | Quién lo usa / de quién depende |
|---|---|---|---|
| `src/app/App.tsx` | Router / páginas | Router y páginas principales: Header, Footer, ProtectedRoute, catálogo (HomePage), detalle (ProductPage), carrito (CartPage), login, búsqueda y recomendados. Declara las rutas /pedidos, /pedidos/:id y /pago/:orderId. | Usa useAuth, useCart, http-catalog/http-orders, OrdersPages, PaymentPage, shared/ui. |
| `src/app/AuthContext.tsx` | Estado global | Sesión del usuario: signIn llama a POST /api/auth/login, guarda el token en sessionStorage y carga /auth/me; signOut lo borra. | Lo usan App.tsx (LoginPage, ProtectedRoute, Header) y CartContext. |
| `src/app/CartContext.tsx` | frontend · app (estado compartido entre páginas). | Estado global del carrito REAL (FE-13). Lee y modifica el carrito de orders-service y expone el contador de la navbar (itemCount), el total y las acciones. Se recarga al iniciar o cerrar sesión. | modules/cart/adapters/http-cart.repository.ts y AuthContext (usuario actual). |
| `src/app/StaffRoute.tsx` | frontend · app (enrutamiento). | Protección por rol (FE-18): deja pasar solo a usuarios STAFF; cualquier otro rol vuelve al inicio. Es una ayuda de interfaz: la seguridad real la impone catalog-service con @Roles('STAFF'). | AuthContext (usuario actual) y la ruta /admin/catalogo de App.tsx. |
| `src/main.tsx` | Entrada | Punto de entrada de React: monta <App/> dentro de BrowserRouter, AuthProvider y CartProvider. | Lo carga index.html (Vite). Usa App.tsx, AuthContext y CartContext. |
| `src/modules/cart/adapters/http-cart.repository.ts` | frontend · módulo cart · adaptador. | Adaptador HTTP del carrito real (FE-13): el carrito vive en orders-service, así se conserva entre dispositivos y el checkout usa los precios y el stock actuales. | api-gateway → /api/orders/cart/* (orders-service) mediante shared/api-client.ts. |
| `src/modules/cart/adapters/memory-cart.repository.ts` | Adaptador (mock) | Carrito en memoria de la Entrega 1. Ya no lo usa la UI (reemplazado por http-cart.repository). | Implementa CartRepository (puerto). |
| `src/modules/cart/ports/cart.repository.ts` | Puerto | Contratos del carrito: el de la Entrega 1 (CartLine) y el del carrito real (ServerCart, ServerCartLine). | Lo usan CartContext y http-cart.repository. |
| `src/modules/catalog/ProductPhoto.tsx` | frontend · módulo catalog · componente de presentación. | Imagen de un producto. Usa la primera imagen del catálogo real (servida por el Gateway en /api/catalog/uploads/...) y, para los productos del mock (recomendados), la foto local de /campus. | ProductCard/ProductPage (App.tsx), páginas de carrito y pedidos; shared/api-client (assetUrl). |
| `src/modules/catalog/adapters/http-catalog.repository.ts` | frontend · módulo catalog · adaptador. | Adaptador HTTP del catálogo (FE-11, FE-12): lista paginada con filtros, detalle y categorías, y (FE-17) las operaciones de gestión de STAFF: crear, editar, activar/desactivar, inventario e imágenes; mapeando la respuesta de catalog-service al tipo ShopProduct que usan las vistas. | api-gateway → /api/catalog/* (catalog-service) mediante shared/api-client.ts. |
| `src/modules/catalog/adapters/mock-catalog.repository.ts` | Adaptador (mock) | Productos de ejemplo de la Entrega 1. Sigue alimentando a búsqueda y recomendados (módulos que siguen en mock). | Lo usan mock-search y mock-recommendations. |
| `src/modules/catalog/pages/AdminCatalogPage.tsx` | frontend · módulo catalog · página. | Panel de administración del catálogo (FE-17, /admin/catalogo), solo para STAFF: tabla de productos (incluidos los desactivados), crear y editar, ajustar inventario (+/- unidades), subir imágenes, activar y desactivar (con confirmación) y crear o renombrar categorías. La UI oculta el panel a otros roles, pero la seguridad real la impone catalog-service (@Roles('STAFF')). | http-catalog.repository.ts (httpCatalogRepository para leer, httpCatalogAdmin para escribir), shared/ui.tsx (money, ConfirmDialog, Pager) y ProductPhoto. |
| `src/modules/catalog/ports/catalog.repository.ts` | Puerto | Tipos del catálogo: Product (mock) y ShopProduct/ProductPage/ShopCatalogRepository (API real); fromMockProduct adapta uno al otro. | Lo usan App.tsx, http-catalog.repository y ProductPhoto. |
| `src/modules/orders/adapters/http-orders.repository.ts` | frontend · módulo orders · adaptador. | Adaptador HTTP de pedidos (FE-14, FE-15): checkout, historial paginado, detalle y cancelación. | api-gateway → /api/orders/* (orders-service) mediante shared/api-client.ts. |
| `src/modules/orders/adapters/mock-orders.repository.ts` | Adaptador (mock) | Pedidos simulados de la Entrega 1; reemplazado por http-orders.repository. | Implementa OrdersRepository. |
| `src/modules/orders/pages/OrdersPages.tsx` | frontend · módulo orders · páginas. | Páginas de pedidos: - OrdersPage (/pedidos, FE-14): historial paginado con número, fecha, total y estado. - OrderDetailPage (/pedidos/:id, FE-15): detalle; si está pendiente, «Pagar ahora» y «Cancelar pedido» (con confirmación); si está pagado, la referencia del pago. | http-orders.repository.ts, shared/ui.tsx y la página de pago (/pago/:orderId). |
| `src/modules/orders/ports/orders.repository.ts` | Puerto | Contrato de pedidos de la Entrega 1. | Lo implementa mock-orders.repository. |
| `src/modules/payments/adapters/http-payment.repository.ts` | frontend · módulo payments · adaptador. | Adaptador HTTP de la pasarela simulada (FE-16): métodos y bancos de prueba, y procesar un pago. Los datos de la tarjeta solo viajan en la petición: nunca se guardan ni se registran en consola. | api-gateway → /api/payments/* (payments-service) mediante shared/api-client.ts. |
| `src/modules/payments/adapters/mock-payment.repository.ts` | Adaptador (mock) | Pago simulado en el navegador de la Entrega 1; reemplazado por http-payment.repository. | Implementa PaymentRepository. |
| `src/modules/payments/pages/PaymentPage.tsx` | frontend · módulo payments · página. | Pantalla de la pasarela de pagos SIMULADA (FE-16): aviso fijo, resumen del pedido, tarjeta (Luhn, marca, MM/AA, CVV oculto) o PSE con bancos de prueba, panel de tarjetas de prueba, botón con spinner que evita el doble clic y resultados aprobado / rechazado / error. Los datos de la tarjeta viven solo en el estado de esta página: nunca van a localStorage, sessionStorage ni a la consola, y se borran al terminar o al salir. | http-payment.repository.ts, http-orders.repository.ts y utils/card.ts. |
| `src/modules/payments/ports/payment.repository.ts` | Puerto | Contrato de pagos de la Entrega 1. | Lo implementa mock-payment.repository. |
| `src/modules/payments/utils/card.ts` | frontend · módulo payments · utilidades puras. | Utilidades de tarjeta en el cliente (validación previa; el backend valida de nuevo): Luhn, marca por prefijo, formato en grupos de 4 y vencimiento MM/AA. | PaymentPage. |
| `src/modules/recommendations/adapters/mock-recommendations.repository.ts` | Adaptador (mock) | Recomendaciones simuladas (siguen en mock en esta entrega). | Lo usa RecommendedPage (App.tsx). |
| `src/modules/recommendations/ports/recommendations.repository.ts` | Puerto | Contrato de recomendaciones. | Lo implementa mock-recommendations.repository. |
| `src/modules/search/adapters/mock-search.repository.ts` | Adaptador (mock) | Búsqueda simulada de la Entrega 1. La búsqueda visible ya usa el catálogo real (?q=). | Implementa SearchRepository. |
| `src/modules/search/ports/search.repository.ts` | Puerto | Contrato de búsqueda. | Lo implementa mock-search.repository. |
| `src/shared/api-client.ts` | frontend · shared (adaptador HTTP común a todos los módulos). | Cliente HTTP ÚNICO del frontend (FE-09). Usa VITE_API_URL (el Gateway), agrega el token Bearer, traduce los errores { code, message } a ApiError con mensajes en español (FE-10) y, ante un 401 con sesión abierta, limpia la sesión y vuelve a /login. | api-gateway (/api/*) y los adaptadores http-*.repository.ts de cada módulo. |
| `src/shared/ui.tsx` | frontend · shared (componentes de presentación). | Piezas de interfaz compartidas por las páginas de la Entrega 2: formato de precios en COP, insignia de estado del pedido (sin colores nuevos), modal de confirmación propio y paginador. | App.tsx, páginas de pedidos y de pago. |
| `src/vite-env.d.ts` | Config | Tipos de Vite para import.meta.env (VITE_API_URL). | Lo usa TypeScript al compilar shared/api-client.ts. |

## 11. Librerías usadas

Versiones tal como están en cada `package.json` (el `package-lock.json` fija la exacta). La raíz no tiene dependencias propias: solo declara los workspaces.

### users-service

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@nestjs/common` | ^12.3.2 | dependencia | Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes, excepciones). | controladores, guards, filtros y módulos |
| `@nestjs/config` | ^12.0.1 | dependencia | Lee variables de entorno (.env / docker-compose) y las valida al arrancar. | *.module.ts, config/*.config.ts |
| `@nestjs/core` | ^12.3.2 | dependencia | Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias. | main.ts, *.module.ts |
| `@nestjs/jwt` | ^12.0.5 | dependencia | Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET. | jwt-token.service.ts, gateway-auth.guard.ts, security/*.guards.ts |
| `@nestjs/mongoose` | ^12.0.0 | dependencia | Integra Mongoose con NestJS (conexión y registro de esquemas). | *-core.module.ts, persistence/* |
| `@nestjs/platform-express` | ^12.3.2 | dependencia | Servidor HTTP Express bajo NestJS; también multer para multipart (subida de imágenes). | main.ts, catalog products controller |
| `@nestjs/throttler` | ^6.7.1 | dependencia | Límite de peticiones por minuto (anti fuerza bruta / abuso). En payments se usa un guard propio por compatibilidad con Jest. | módulos raíz (users, catalog, orders) |
| `bcryptjs` | ^3.0.3 | dependencia | Hash de contraseñas (nunca se guardan en texto plano). | bcrypt-password-hasher.ts, seed-users.ts |
| `class-transformer` | ^0.5.1 | dependencia | Convierte el JSON recibido en instancias de DTO (tipos numéricos, etc.). | http/dto/* |
| `class-validator` | ^0.15.1 | dependencia | Valida los DTO con decoradores (@IsString, @Min…) y responde 400 si algo no cumple. | http/dto/* |
| `helmet` | ^8.1.0 | dependencia | Cabeceras HTTP de seguridad. | main.ts / configure-app.ts |
| `mongoose` | ^9.11.4 | dependencia | ODM de MongoDB: esquemas, índices (únicos, parciales) y consultas. | persistence/schemas/*, mongo-*.repository.ts |
| `reflect-metadata` | ^0.2.2 | dependencia | Metadatos de decoradores que necesita la inyección de dependencias de NestJS. | main.ts |
| `rxjs` | ^7.8.2 | dependencia | Dependencia interna de NestJS (interceptores, observables). | interna de NestJS |
| `@nestjs/cli` | ^12.0.11 | desarrollo | Compila y ejecuta en modo watch (nest build / nest start --watch). | scripts build y start:dev |
| `@nestjs/schematics` | ^12.0.12 | desarrollo | Plantillas del CLI de Nest. | nest-cli.json |
| `@nestjs/testing` | ^12.5.0 | desarrollo | Crea módulos de prueba y permite sobrescribir proveedores (fakes). | test/*.e2e-spec.ts |
| `@types/express` | ^4.17.21 | desarrollo | Tipos de Express para TypeScript. | controladores, proxy del gateway |
| `@types/jest` | ^30.0.0 | desarrollo | Tipos de Jest. | *.spec.ts |
| `@types/node` | ^26.6.6 | desarrollo | Tipos de Node (fetch, crypto, Buffer). | todo el servicio |
| `@types/supertest` | ^6.0.3 | desarrollo | Tipos de Supertest. | test/*.e2e-spec.ts |
| `jest` | ^30.5.2 | desarrollo | Ejecuta las pruebas unitarias y E2E y mide cobertura. | *.spec.ts, test/* |
| `mongodb-memory-server` | ^11.3.0 | desarrollo | MongoDB real en memoria para los E2E (sin Docker). | test/*.e2e-spec.ts |
| `supertest` | ^7.3.2 | desarrollo | Hace peticiones HTTP a la app de prueba en los E2E. | test/*.e2e-spec.ts |
| `ts-jest` | ^29.4.15 | desarrollo | Permite que Jest ejecute TypeScript. | jest.config.js |
| `typescript` | ^6.0.3 | desarrollo | Compilador de TypeScript. | tsconfig*.json |

### api-gateway

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@nestjs/common` | ^12.3.2 | dependencia | Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes, excepciones). | controladores, guards, filtros y módulos |
| `@nestjs/config` | ^12.0.1 | dependencia | Lee variables de entorno (.env / docker-compose) y las valida al arrancar. | *.module.ts, config/*.config.ts |
| `@nestjs/core` | ^12.3.2 | dependencia | Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias. | main.ts, *.module.ts |
| `@nestjs/jwt` | ^12.0.5 | dependencia | Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET. | jwt-token.service.ts, gateway-auth.guard.ts, security/*.guards.ts |
| `@nestjs/platform-express` | ^12.3.2 | dependencia | Servidor HTTP Express bajo NestJS; también multer para multipart (subida de imágenes). | main.ts, catalog products controller |
| `helmet` | ^8.1.0 | dependencia | Cabeceras HTTP de seguridad. | main.ts / configure-app.ts |
| `reflect-metadata` | ^0.2.2 | dependencia | Metadatos de decoradores que necesita la inyección de dependencias de NestJS. | main.ts |
| `rxjs` | ^7.8.1 | dependencia | Dependencia interna de NestJS (interceptores, observables). | interna de NestJS |
| `@nestjs/cli` | ^12.0.11 | desarrollo | Compila y ejecuta en modo watch (nest build / nest start --watch). | scripts build y start:dev |
| `@nestjs/schematics` | ^12.0.12 | desarrollo | Plantillas del CLI de Nest. | nest-cli.json |
| `@nestjs/testing` | ^12.5.0 | desarrollo | Crea módulos de prueba y permite sobrescribir proveedores (fakes). | test/*.e2e-spec.ts |
| `@types/express` | ^4.17.21 | desarrollo | Tipos de Express para TypeScript. | controladores, proxy del gateway |
| `@types/node` | ^26.6.6 | desarrollo | Tipos de Node (fetch, crypto, Buffer). | todo el servicio |
| `@types/jest` | ^30.0.0 | desarrollo | Tipos de Jest. | *.spec.ts |
| `@types/supertest` | ^6.0.3 | desarrollo | Tipos de Supertest. | test/*.e2e-spec.ts |
| `jest` | ^30.5.2 | desarrollo | Ejecuta las pruebas unitarias y E2E y mide cobertura. | *.spec.ts, test/* |
| `supertest` | ^7.3.2 | desarrollo | Hace peticiones HTTP a la app de prueba en los E2E. | test/*.e2e-spec.ts |
| `ts-jest` | ^29.4.15 | desarrollo | Permite que Jest ejecute TypeScript. | jest.config.js |
| `typescript` | ^6.0.3 | desarrollo | Compilador de TypeScript. | tsconfig*.json |

### catalog-service

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@nestjs/common` | ^12.3.2 | dependencia | Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes, excepciones). | controladores, guards, filtros y módulos |
| `@nestjs/config` | ^12.0.1 | dependencia | Lee variables de entorno (.env / docker-compose) y las valida al arrancar. | *.module.ts, config/*.config.ts |
| `@nestjs/core` | ^12.3.2 | dependencia | Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias. | main.ts, *.module.ts |
| `@nestjs/jwt` | ^12.0.5 | dependencia | Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET. | jwt-token.service.ts, gateway-auth.guard.ts, security/*.guards.ts |
| `@nestjs/mongoose` | ^12.0.0 | dependencia | Integra Mongoose con NestJS (conexión y registro de esquemas). | *-core.module.ts, persistence/* |
| `@nestjs/platform-express` | ^12.3.2 | dependencia | Servidor HTTP Express bajo NestJS; también multer para multipart (subida de imágenes). | main.ts, catalog products controller |
| `@nestjs/throttler` | ^6.7.1 | dependencia | Límite de peticiones por minuto (anti fuerza bruta / abuso). En payments se usa un guard propio por compatibilidad con Jest. | módulos raíz (users, catalog, orders) |
| `class-transformer` | ^0.5.1 | dependencia | Convierte el JSON recibido en instancias de DTO (tipos numéricos, etc.). | http/dto/* |
| `class-validator` | ^0.15.1 | dependencia | Valida los DTO con decoradores (@IsString, @Min…) y responde 400 si algo no cumple. | http/dto/* |
| `helmet` | ^8.1.0 | dependencia | Cabeceras HTTP de seguridad. | main.ts / configure-app.ts |
| `mongoose` | ^9.11.4 | dependencia | ODM de MongoDB: esquemas, índices (únicos, parciales) y consultas. | persistence/schemas/*, mongo-*.repository.ts |
| `reflect-metadata` | ^0.2.2 | dependencia | Metadatos de decoradores que necesita la inyección de dependencias de NestJS. | main.ts |
| `rxjs` | ^7.8.1 | dependencia | Dependencia interna de NestJS (interceptores, observables). | interna de NestJS |
| `@nestjs/cli` | ^12.0.11 | desarrollo | Compila y ejecuta en modo watch (nest build / nest start --watch). | scripts build y start:dev |
| `@nestjs/testing` | ^12.5.0 | desarrollo | Crea módulos de prueba y permite sobrescribir proveedores (fakes). | test/*.e2e-spec.ts |
| `@types/express` | ^4.17.21 | desarrollo | Tipos de Express para TypeScript. | controladores, proxy del gateway |
| `@types/jest` | ^30.0.0 | desarrollo | Tipos de Jest. | *.spec.ts |
| `@types/node` | ^26.6.6 | desarrollo | Tipos de Node (fetch, crypto, Buffer). | todo el servicio |
| `@types/supertest` | ^6.0.3 | desarrollo | Tipos de Supertest. | test/*.e2e-spec.ts |
| `jest` | ^30.5.2 | desarrollo | Ejecuta las pruebas unitarias y E2E y mide cobertura. | *.spec.ts, test/* |
| `mongodb-memory-server` | ^11.3.0 | desarrollo | MongoDB real en memoria para los E2E (sin Docker). | test/*.e2e-spec.ts |
| `supertest` | ^7.3.2 | desarrollo | Hace peticiones HTTP a la app de prueba en los E2E. | test/*.e2e-spec.ts |
| `ts-jest` | ^29.4.15 | desarrollo | Permite que Jest ejecute TypeScript. | jest.config.js |
| `typescript` | ^6.0.3 | desarrollo | Compilador de TypeScript. | tsconfig*.json |

### orders-service

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@nestjs/common` | ^12.3.2 | dependencia | Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes, excepciones). | controladores, guards, filtros y módulos |
| `@nestjs/config` | ^12.0.1 | dependencia | Lee variables de entorno (.env / docker-compose) y las valida al arrancar. | *.module.ts, config/*.config.ts |
| `@nestjs/core` | ^12.3.2 | dependencia | Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias. | main.ts, *.module.ts |
| `@nestjs/jwt` | ^12.0.5 | dependencia | Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET. | jwt-token.service.ts, gateway-auth.guard.ts, security/*.guards.ts |
| `@nestjs/mongoose` | ^12.0.0 | dependencia | Integra Mongoose con NestJS (conexión y registro de esquemas). | *-core.module.ts, persistence/* |
| `@nestjs/platform-express` | ^12.3.2 | dependencia | Servidor HTTP Express bajo NestJS; también multer para multipart (subida de imágenes). | main.ts, catalog products controller |
| `@nestjs/throttler` | ^6.7.1 | dependencia | Límite de peticiones por minuto (anti fuerza bruta / abuso). En payments se usa un guard propio por compatibilidad con Jest. | módulos raíz (users, catalog, orders) |
| `class-transformer` | ^0.5.1 | dependencia | Convierte el JSON recibido en instancias de DTO (tipos numéricos, etc.). | http/dto/* |
| `class-validator` | ^0.15.1 | dependencia | Valida los DTO con decoradores (@IsString, @Min…) y responde 400 si algo no cumple. | http/dto/* |
| `helmet` | ^8.1.0 | dependencia | Cabeceras HTTP de seguridad. | main.ts / configure-app.ts |
| `mongoose` | ^9.11.4 | dependencia | ODM de MongoDB: esquemas, índices (únicos, parciales) y consultas. | persistence/schemas/*, mongo-*.repository.ts |
| `reflect-metadata` | ^0.2.2 | dependencia | Metadatos de decoradores que necesita la inyección de dependencias de NestJS. | main.ts |
| `rxjs` | ^7.8.1 | dependencia | Dependencia interna de NestJS (interceptores, observables). | interna de NestJS |
| `@nestjs/cli` | ^12.0.11 | desarrollo | Compila y ejecuta en modo watch (nest build / nest start --watch). | scripts build y start:dev |
| `@nestjs/testing` | ^12.5.0 | desarrollo | Crea módulos de prueba y permite sobrescribir proveedores (fakes). | test/*.e2e-spec.ts |
| `@types/express` | ^4.17.21 | desarrollo | Tipos de Express para TypeScript. | controladores, proxy del gateway |
| `@types/jest` | ^30.0.0 | desarrollo | Tipos de Jest. | *.spec.ts |
| `@types/node` | ^26.6.6 | desarrollo | Tipos de Node (fetch, crypto, Buffer). | todo el servicio |
| `@types/supertest` | ^6.0.3 | desarrollo | Tipos de Supertest. | test/*.e2e-spec.ts |
| `jest` | ^30.5.2 | desarrollo | Ejecuta las pruebas unitarias y E2E y mide cobertura. | *.spec.ts, test/* |
| `mongodb-memory-server` | ^11.3.0 | desarrollo | MongoDB real en memoria para los E2E (sin Docker). | test/*.e2e-spec.ts |
| `supertest` | ^7.3.2 | desarrollo | Hace peticiones HTTP a la app de prueba en los E2E. | test/*.e2e-spec.ts |
| `ts-jest` | ^29.4.15 | desarrollo | Permite que Jest ejecute TypeScript. | jest.config.js |
| `typescript` | ^6.0.3 | desarrollo | Compilador de TypeScript. | tsconfig*.json |

### payments-service

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@nestjs/common` | ^12.3.2 | dependencia | Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes, excepciones). | controladores, guards, filtros y módulos |
| `@nestjs/config` | ^12.0.1 | dependencia | Lee variables de entorno (.env / docker-compose) y las valida al arrancar. | *.module.ts, config/*.config.ts |
| `@nestjs/core` | ^12.3.2 | dependencia | Núcleo de NestJS: crea la aplicación y el contenedor de inyección de dependencias. | main.ts, *.module.ts |
| `@nestjs/jwt` | ^12.0.5 | dependencia | Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET. | jwt-token.service.ts, gateway-auth.guard.ts, security/*.guards.ts |
| `@nestjs/mongoose` | ^12.0.0 | dependencia | Integra Mongoose con NestJS (conexión y registro de esquemas). | *-core.module.ts, persistence/* |
| `@nestjs/platform-express` | ^12.3.2 | dependencia | Servidor HTTP Express bajo NestJS; también multer para multipart (subida de imágenes). | main.ts, catalog products controller |
| `@nestjs/throttler` | ^6.7.1 | dependencia | Límite de peticiones por minuto (anti fuerza bruta / abuso). En payments se usa un guard propio por compatibilidad con Jest. | módulos raíz (users, catalog, orders) |
| `class-transformer` | ^0.5.1 | dependencia | Convierte el JSON recibido en instancias de DTO (tipos numéricos, etc.). | http/dto/* |
| `class-validator` | ^0.15.1 | dependencia | Valida los DTO con decoradores (@IsString, @Min…) y responde 400 si algo no cumple. | http/dto/* |
| `helmet` | ^8.1.0 | dependencia | Cabeceras HTTP de seguridad. | main.ts / configure-app.ts |
| `mongoose` | ^9.11.4 | dependencia | ODM de MongoDB: esquemas, índices (únicos, parciales) y consultas. | persistence/schemas/*, mongo-*.repository.ts |
| `reflect-metadata` | ^0.2.2 | dependencia | Metadatos de decoradores que necesita la inyección de dependencias de NestJS. | main.ts |
| `rxjs` | ^7.8.1 | dependencia | Dependencia interna de NestJS (interceptores, observables). | interna de NestJS |
| `@nestjs/cli` | ^12.0.11 | desarrollo | Compila y ejecuta en modo watch (nest build / nest start --watch). | scripts build y start:dev |
| `@nestjs/testing` | ^12.5.0 | desarrollo | Crea módulos de prueba y permite sobrescribir proveedores (fakes). | test/*.e2e-spec.ts |
| `@types/express` | ^4.17.21 | desarrollo | Tipos de Express para TypeScript. | controladores, proxy del gateway |
| `@types/jest` | ^30.0.0 | desarrollo | Tipos de Jest. | *.spec.ts |
| `@types/node` | ^26.6.6 | desarrollo | Tipos de Node (fetch, crypto, Buffer). | todo el servicio |
| `@types/supertest` | ^6.0.3 | desarrollo | Tipos de Supertest. | test/*.e2e-spec.ts |
| `jest` | ^30.5.2 | desarrollo | Ejecuta las pruebas unitarias y E2E y mide cobertura. | *.spec.ts, test/* |
| `mongodb-memory-server` | ^11.3.0 | desarrollo | MongoDB real en memoria para los E2E (sin Docker). | test/*.e2e-spec.ts |
| `supertest` | ^7.3.2 | desarrollo | Hace peticiones HTTP a la app de prueba en los E2E. | test/*.e2e-spec.ts |
| `ts-jest` | ^29.4.15 | desarrollo | Permite que Jest ejecute TypeScript. | jest.config.js |
| `typescript` | ^6.0.3 | desarrollo | Compilador de TypeScript. | tsconfig*.json |

### frontend

| Librería | Versión | Tipo | Para qué se usa en este proyecto | Dónde se usa |
|---|---|---|---|---|
| `@vitejs/plugin-react` | ^6.3.0 | dependencia | Soporte de JSX y recarga rápida para Vite. | vite.config.ts |
| `react` | ^19.3.1 | dependencia | Biblioteca de interfaz: componentes y estado. | todo frontend/src |
| `react-dom` | ^19.3.1 | dependencia | Pinta React en el navegador. | main.tsx |
| `react-router-dom` | ^7.18.5 | dependencia | Rutas del frontend (/, /producto/:id, /carrito, /pedidos/:id, /pago/:orderId). | App.tsx, páginas |
| `typescript` | ^7.0.2 | dependencia | Compilador de TypeScript. | tsconfig*.json |
| `vite` | ^8.3.8 | dependencia | Servidor de desarrollo y empaquetador del frontend. | vite.config.ts, npm run dev/build |
| `@testing-library/dom` | ^10.4.2 | desarrollo | Consultas al DOM que usa @testing-library/react. | pruebas del frontend |
| `@testing-library/react` | ^16.3.3 | desarrollo | Renderiza componentes en las pruebas y los busca como lo haría un usuario (por etiqueta o texto). | StaffRoute.test.tsx, PaymentPage.test.tsx |
| `@testing-library/user-event` | ^14.6.15 | desarrollo | Simula escritura y clics reales en las pruebas. | PaymentPage.test.tsx |
| `@types/react` | ^19.3.0 | desarrollo | Tipos de React. | frontend |
| `@types/react-dom` | ^19.3.0 | desarrollo | Tipos de React DOM. | frontend |
| `jsdom` | ^31.2.0 | desarrollo | DOM simulado para probar componentes React sin navegador. | vitest.config.ts |
| `vitest` | ^5.1.2 | desarrollo | Ejecuta las pruebas del frontend (npm test --workspace @univalle/frontend). | src/**/*.test.ts(x), vitest.config.ts |

## 12. Pruebas

Las pruebas de los servicios usan Jest en modo ESM; el script `test` de cada `package.json` ya trae las banderas de Node necesarias.
Los E2E levantan un MongoDB en memoria (`mongodb-memory-server`, descarga el binario `7.0.24` la primera vez) y no necesitan Docker.

```bash
npm test --workspace @univalle/catalog-service        # unitarias + E2E (CA-C*)
npm test --workspace @univalle/orders-service         # unitarias + E2E (CA-O01..O18)
npm test --workspace @univalle/payments-service       # unitarias + E2E (CA-P01..P15)
npm test --workspace @univalle/api-gateway            # proxy, rutas internas, auth
npm test --workspace @univalle/users-service          # Entrega 1
npm run test:cov --workspace @univalle/orders-service # cobertura (también catalog y payments)
npm test                                              # todos los workspaces
```

Resultados de referencia de esta entrega: catalog 96/96, orders 82/82 (cobertura 98.9 %), payments 84/84 (100 % de
sentencias), gateway 25/25, users 20/21 (CA-05 es una falla conocida de la prueba de la Entrega 1: el token de prueba trae un
`sub` fijo distinto del `_id` sembrado; no es un error del servicio).

Frontend (Vitest + Testing Library, DOM simulado con jsdom; no necesita backend):

```bash
npm test --workspace @univalle/frontend     # 29 pruebas
npm run build --workspace @univalle/frontend   # compila con chequeo de tipos (tsc -b)
```

Cubren: Luhn, marca y vencimiento (`card.test.ts`); cliente HTTP con `fetch` simulado: Bearer, mensajes en español, 503 y
401 → `/login` (`api-client.test.ts`); adaptador del catálogo (`http-catalog.repository.test.ts`); protección por rol STAFF
(`StaffRoute.test.tsx`); validación del formulario de producto (`AdminCatalogPage.test.ts`); y la pasarela simulada con
adaptadores falsos: validación, pago aprobado, pago rechazado y que la tarjeta no queda guardada (`PaymentPage.test.tsx`).

Integración real: `npm run smoke` (sección 7).

Verificaciones de documentación (Git Bash/WSL):

```bash
npm run check:docs       # scripts/check-docs-coverage.sh: cada .ts/.tsx de src/ debe aparecer en la sección 10
npm run check:comments   # scripts/check-guide-comments.sh: cada archivo debe tener el comentario guía PROPÓSITO:
```

`check:comments` pasa para todo el código de la Entrega 2. Los archivos de la **Entrega 1** (users-service, partes del
Gateway y del frontend) se comentaron en la rama `feature/comentarios-guia` (Fase 12, commits `docs(comments)`); con esa
rama integrada, `check:comments` pasa en los 164 archivos. Para comprobar que la Fase 12 **solo** agregó comentarios:

```bash
node scripts/verify-comments-only.mjs feature/entrega-2   # desde la rama feature/comentarios-guia
```

Compara cada archivo modificado contra la base sin comentarios (`ts.transpileModule` con `removeComments` para .ts/.tsx,
sin `/* */` para .css, sin líneas `#` para Dockerfile/.yml/.sh) y falla si cambió cualquier otra cosa.

## 13. Solución de problemas

| # | Síntoma | Causa probable | Solución |
|---|---|---|---|
| 1 | `Bind for 0.0.0.0:3000 failed: port is already allocated` o `EADDRINUSE` | Otro proceso usa 3000/3001/8080 | Windows: `netstat -ano \| findstr :8080` y cierra ese proceso, o cambia el puerto publicado en `docker-compose.yml` |
| 2 | 401 en todas las rutas después de iniciar sesión | `JWT_SECRET` distinto entre users-service y gateway/servicios | Pon el mismo valor en todos (sección 4) y reinicia; con Docker basta el `.env` de la raíz |
| 3 | 403 en `/internal/*` (logs de orders o payments) | `INTERNAL_API_KEY` distinta entre catalog, orders y payments | Usa el mismo valor en los tres y reinicia |
| 4 | 503 `CATALOG_UNAVAILABLE` al agregar al carrito o confirmar | catalog-service caído o `CATALOG_SERVICE_URL` mal escrita | `docker compose ps` / `logs catalog-service`; sin Docker revisa `services/orders-service/.env` |
| 5 | 503 `ORDERS_UNAVAILABLE` al pagar | orders-service caído o `ORDERS_SERVICE_URL` mal | Levántalo; si ya se había aprobado, el pago quedó `REFUNDED` y el pedido sigue pendiente: vuelve a pagar |
| 6 | Las imágenes de productos no cargan | Se piden sin pasar por el Gateway, `VITE_API_URL` incorrecta o se borró el volumen | Deben verse en `http://localhost:8080/api/catalog/uploads/...`; reconstruye el frontend si cambiaste `VITE_API_URL` |
| 7 | Un `*-db` nunca queda `healthy` | Volumen dañado o poco espacio/memoria en Docker | `docker compose logs catalog-db`; como último recurso `docker compose down -v` (borra datos) |
| 8 | Error de CORS en la consola del navegador | `FRONTEND_ORIGIN` no coincide con la URL del frontend | Ajusta `FRONTEND_ORIGIN` (p. ej. `http://localhost:5173` si usas Vite sin `--port 3000`) |
| 9 | Los cambios de código no aparecen en Docker | Imagen en caché | `docker compose build --no-cache <servicio>` y `docker compose up -d <servicio>` |
| 10 | El catálogo sale vacío | El seed no corrió: `NODE_ENV=production` o la BD ya tenía datos de otra versión | Usa `NODE_ENV=development`; para resembrar: `docker compose down -v` |
| 11 | 403 al crear productos o subir imágenes | El usuario no es STAFF | Usa `marta.diaz@correounivalle.edu.co` |
| 12 | 400/413 al subir una imagen | No es multipart, el campo no se llama `file`, tipo no permitido o supera `MAX_IMAGE_MB` (Gateway: 10 MB) | `curl -F "file=@foto.png" -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/catalog/products/<id>/images` |
| 13 | El stock no baja al agregar al carrito | Es lo esperado: el stock se reserva en el **checkout**, no en el carrito | Confirma el pedido; si lo cancelas, el stock vuelve |
| 14 | El pago sale rechazado siempre | Se usa una tarjeta de prueba de rechazo (`…0002`, `…9995`) o `BANCO_RECHAZADO` | Usa `4242 4242 4242 4242` o `BANCO_APROBADO` (sección 8) |
| 15 | `bash\r: No such file or directory` o `$'\r': command not found` al correr un `.sh` | El script quedó con saltos de línea CRLF (Windows) o se ejecutó en PowerShell | Ejecútalo en Git Bash/WSL; el repo fuerza LF con `.gitattributes` (`git add --renormalize .` si lo clonaste antes) |
| 16 | `<servicio> no puede iniciar: faltan las variables de entorno ...` al arrancar | Falta un `.env` o una variable obligatoria | Copia el `.env.example` correspondiente y complétalo |
| 17 | 429 `TOO_MANY_REQUESTS` al pagar | Más de 10 intentos de pago por minuto desde la misma IP | Espera un minuto |

## 14. Cómo agregar el próximo microservicio

Para Búsqueda o Recomendación, repetir el patrón de catalog/orders/payments:

1. Escribe la spec en `specs/0X-<servicio>/spec.md` (requisitos, criterios de aceptación CA-*, contratos HTTP).
2. Copia la estructura de `services/payments-service` (el más pequeño): `domain` → `application` (puertos con tokens `Symbol` y casos de uso puros) → `infrastructure` (Mongo, HTTP, guards, config validada).
3. Agrega el workspace a `package.json` de la raíz (`dev:<servicio>`) y **la línea `COPY services/<servicio>/package.json ...` en todos los Dockerfile** (si no, `npm ci` falla).
4. Dale **su propia BD** (`<servicio>-db` en `docker-compose.yml`) y no publiques su puerto.
5. Si necesita datos de otro servicio, consúmelos por `/internal/*` con `X-Internal-Key` y respeta la dirección de dependencias (sin ciclos).
6. Registra el prefijo público en `services/api-gateway/src/routes.config.ts` y la variable `<SERVICIO>_SERVICE_URL`.
7. En el frontend crea `modules/<servicio>/adapters/http-*.repository.ts` que implemente el puerto existente; las páginas no cambian.
8. Pruebas (unitarias + E2E con `mongodb-memory-server`), pasos nuevos en `scripts/smoke-test.sh`, y actualiza este documento (`scripts/check-docs-coverage.sh` debe pasar).

## 15. Glosario

- **Clean Architecture**: organización en capas donde las dependencias apuntan hacia adentro: `domain` no conoce Mongo ni HTTP; `infrastructure` sí conoce el dominio.
- **Arquitectura hexagonal (puertos y adaptadores)**: el núcleo define *puertos* (interfaces) y el exterior los implementa con *adaptadores*. Así `SimulatedPaymentProcessor` puede reemplazarse por una pasarela real sin tocar `ProcessPaymentUseCase`.
- **Puerto**: interfaz que necesita un caso de uso, p. ej. `CatalogGateway` u `OrderRepository` (`application/ports/*.ports.ts`).
- **Adaptador**: implementación concreta de un puerto, p. ej. `http-catalog.gateway.ts` (HTTP) o `mongo-orders.repositories.ts` (Mongo).
- **Caso de uso**: una acción del negocio (checkout, pagar, cancelar) en una clase pura que se prueba sin framework.
- **Value object**: valor inmutable que se valida al crearse (`Money`, `CardNumber` con Luhn, `CardExpiry`, `Email`).
- **Saga / compensación**: secuencia de pasos en varios servicios sin transacción distribuida; si un paso falla se ejecuta la acción contraria (liberar stock, reembolsar).
- **Idempotencia**: repetir la misma operación no cambia el resultado (reservar con el mismo `reservationId` no descuenta dos veces).
- **JWT**: token firmado con `JWT_SECRET` que dice quién es el usuario y su rol; el Gateway y cada servicio lo verifican.
- **Pasarela simulada**: sustituto académico de un procesador de pagos: decide el resultado según datos de prueba, no mueve dinero y no guarda datos sensibles.
