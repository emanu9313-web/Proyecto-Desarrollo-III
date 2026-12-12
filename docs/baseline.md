# Línea base — Univalle Shop (Fase 0 · Entrega 2)

Inventario del repositorio **antes** de empezar la Entrega 2, según la sección 3 de la *Guía SDD — Entrega 2*.
Todo lo que la Entrega 2 construya debe respetar lo que aquí se describe, y cualquier diferencia entre la guía y el repositorio queda registrada en la sección 10.

| Dato | Valor |
| --- | --- |
| Fecha de la auditoría | 2026-12-11 |
| Rama de trabajo | `feature/entrega-2`, creada desde `main` |
| Commit base (fin de la Entrega 1) | `b90cd67` — *fix(frontend): ocultar cabecera del login y mejorar detalle de producto* |
| Repositorio | `https://github.com/emanu9313-web/Proyecto-Desarrollo-III.git` |
| Tags existentes | Ninguno (no existe `v0.1.0`; ver sección 11) |
| Entorno de la auditoría | Windows 11, Git Bash, sin Docker; servicios levantados con `npm run dev:*` y MongoDB 7.0.24 local |

---

## 1. Resultado de la Fase 0

| # | Paso de la guía | Resultado |
| --- | --- | --- |
| 1 | `git status` limpio | ✅ Limpio |
| 2 | `git remote -v` apunta al repositorio de entrega | ✅ Correcto |
| 3 | Crear la rama `feature/entrega-2` | ✅ Creada desde `main` (`b90cd67`) |
| 4 | `docker compose up --build -d` | ⛔ **No ejecutable**: Docker no está instalado en este equipo. Se verificó sin Docker (ver sección 11). |
| 5 | Tests de users-service | ⚠️ 20 de 21 en verde. Falla **CA-05** por un error de la propia prueba, no de la aplicación (ver sección 11). |
| 6 | Tests del api-gateway | ✅ 5 de 5 en verde |
| 7 | Login por el Gateway con usuario del seed | ✅ `200`, con `accessToken` y `expiresIn: 3600` (STUDENT y STAFF) |
| 8 | Login con `@gmail.com` por el Gateway | ✅ `400 INVALID_EMAIL_DOMAIN` |
| 9 | `GET /api/auth/me` con token | ✅ `200` |
| 10 | Abrir `http://localhost:3000`, iniciar sesión y navegar las rutas mock | ✅ `/`, `/buscar`, `/recomendados`, `/producto/:id`, `/carrito`, `/pedidos` y `/pago` cargan sin errores en consola |

### Regression gate al cierre de la Fase 0 (sección 3.2)

| # | Verificación | Resultado |
| --- | --- | --- |
| 1 | Tests de users-service | ⚠️ 20/21 (CA-05 falla por un error de la prueba; ver R2) |
| 2 | Login por el Gateway con usuario del seed | ✅ 200 + `accessToken` |
| 3 | Login con `@gmail.com` por el Gateway | ✅ 400 `INVALID_EMAIL_DOMAIN` |
| 4 | `npm run build` del frontend | ✅ Sin errores |
| 5 | `docker compose up --build` desde cero | ⛔ No verificable: sin Docker (ver R1) |
| 6 | Tests de los servicios nuevos | — (todavía no hay servicios nuevos) |

---

## 2. Versiones instaladas

| Herramienta | Versión |
| --- | --- |
| Node.js / npm | 24.18.0 / 11.16.0 (`engines.node >= 22.12.0` en el `package.json` raíz) |
| NestJS (`@nestjs/core`, `@nestjs/common`) | 12.3.2 |
| `@nestjs/cli` | 12.0.11 |
| `@nestjs/mongoose` / `mongoose` | 12.0.0 / 9.11.4 |
| `@nestjs/jwt` / `@nestjs/config` / `@nestjs/throttler` | 12.0.5 / 12.0.1 / 6.7.1 |
| `class-validator` / `class-transformer` | 0.15.1 / 0.5.1 |
| `bcryptjs` / `helmet` | 3.0.3 / 8.3.0 |
| React / React DOM / React Router | 19.3.1 / 19.3.1 / 7.18.5 |
| Vite | 8.3.8 |
| TypeScript | 6.0.3 en los servicios; `^7.0.2` declarado en el frontend |
| Jest / ts-jest / Supertest | 30.5.2 / 29.4.15 / 7.3.2 |
| `mongodb-memory-server` | 11.3.0 (binario MongoDB 7.0.24) |
| MongoDB | `mongo:7` en Docker Compose |
| Imágenes base de Docker | `node:24-bookworm-slim` |

**No instalados en ningún paquete:** ESLint, Prettier, Vitest y React Testing Library (la guía los pide; ver sección 10).

---

## 3. Estructura real del repositorio

El repositorio es un **monorepo con npm workspaces** (`"workspaces": ["services/*", "frontend"]`): un solo `npm install` en la raíz.

```
Proyecto-Desarrollo-III/
├── package.json · package-lock.json        # workspaces y scripts dev:* (dev:users, dev:gateway, dev:frontend…)
├── docker-compose.yml · .env.example · .dockerignore
├── README.md · CHANGELOG.md
├── specs/
│   ├── 00-constitution.md
│   ├── 01-auth-service/{spec,plan,tasks}.md
│   ├── 02-api-gateway/spec.md
│   └── 03-frontend/spec.md
├── services/
│   ├── users-service/                     # la guía lo llama "auth-service" (ver sección 10)
│   │   ├── Dockerfile · README.md · jest.config.js · nest-cli.json · tsconfig*.json
│   │   ├── src/
│   │   │   ├── main.ts · app.module.ts · auth.module.ts · configure-app.ts
│   │   │   ├── domain/{entities/user.entity.ts, value-objects/email.vo.ts, errors/auth.errors.ts}
│   │   │   ├── application/{ports/auth.ports.ts, use-cases/{login,get-current-user}.use-case.ts}
│   │   │   └── infrastructure/
│   │   │       ├── http/ (auth.controller, auth.guard, auth-exception.filter, health.controller, login.dto)
│   │   │       ├── persistence/ (user.schema, mongo-user.repository)
│   │   │       ├── security/ (bcrypt-password-hasher, jwt-token.service, login-attempts)
│   │   │       └── seed/ (seed-users)
│   │   └── test/auth.e2e-spec.ts
│   ├── api-gateway/
│   │   ├── Dockerfile · README.md · jest.config.js · nest-cli.json · tsconfig*.json
│   │   ├── src/ (main, app.module, routes.config, gateway-auth.guard, auth-proxy.controller, health.controller)
│   │   └── test/gateway.e2e-spec.ts
│   ├── catalog-service/                   # esqueleto: solo GET /health, sin base de datos
│   │   └── Dockerfile · package.json · tsconfig.json · src/{main.ts, catalog.module.ts}
│   └── orders-service/                    # esqueleto: solo GET /health, sin base de datos
│       └── Dockerfile · package.json · tsconfig.json · src/{main.ts, orders.module.ts}
└── frontend/
    ├── Dockerfile · nginx.conf · index.html · vite.config.ts · tsconfig.json · README.md
    ├── public/campus/*.jpg                # 8 fotos de producto
    └── src/
        ├── main.tsx
        ├── app/ (App.tsx, AuthContext.tsx, CartContext.tsx, styles.css, campus.css)
        ├── shared/api-client.ts
        └── modules/
            ├── catalog/  (ports/catalog.repository.ts, adapters/mock-catalog.repository.ts, ProductPhoto.tsx)
            ├── search/   (ports/search.repository.ts, adapters/mock-search.repository.ts)
            ├── recommendations/ (ports/…, adapters/mock-recommendations.repository.ts)
            ├── cart/     (ports/cart.repository.ts, adapters/memory-cart.repository.ts)
            ├── orders/   (ports/orders.repository.ts, adapters/mock-orders.repository.ts)
            └── payments/ (ports/payment.repository.ts, adapters/mock-payment.repository.ts)
```

`payments-service` **no existe** todavía.

---

## 4. Convenciones de código del backend

Según la regla 12 de la guía, estas convenciones **mandan sobre las de la guía**.

| Tema | Convención en el repositorio | Ejemplo |
| --- | --- | --- |
| Nombres de archivo | `kebab-case` con sufijo de rol | `login.use-case.ts`, `mongo-user.repository.ts`, `email.vo.ts`, `auth.errors.ts`, `login.dto.ts` |
| Capas | `src/domain`, `src/application` (`ports/`, `use-cases/`), `src/infrastructure` (`http/`, `persistence/`, `security/`, `seed/`) | users-service |
| Puertos | Interfaces en `application/ports/*.ports.ts` y tokens de inyección como `Symbol` en el mismo archivo | `USER_REPOSITORY = Symbol('USER_REPOSITORY')` |
| Conexión puerto → adaptador | `{ provide: TOKEN, useExisting: Adaptador }` en el módulo | `auth.module.ts` |
| Casos de uso | Clases TypeScript puras, sin `@Injectable`, creadas con `useFactory` + `inject` | `LoginUseCase` |
| Inyección en adaptadores | `@Inject(TOKEN)` en el constructor | `AuthGuard`, `SeedUsers` |
| DTOs | `class-validator` + `class-transformer`; propiedades con `!` | `LoginDto` (`@Transform` para normalizar el correo) |
| Validación global | `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` con `exceptionFactory` propia | `configure-app.ts` |
| Formato de error | `{ statusCode, code, message }` y, en validación, `details: [{ property, constraints }]` | `AuthExceptionFilter`; `code` en `SNAKE_CASE` (`INVALID_CREDENTIALS`, `VALIDATION_ERROR`) |
| Errores de dominio | Clases que extienden `Error` con un `readonly code` | `InvalidEmailDomainError`, `InvalidCredentialsError` |
| Traducción a HTTP | Un `@Catch()` global en `infrastructure/http` | `AuthExceptionFilter` |
| Variables de entorno | `ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] })` y `config.get`/`getOrThrow`; algunas se leen con `process.env` directamente | `JWT_SECRET` con `getOrThrow`; `PORT`, `FRONTEND_ORIGIN` y `BCRYPT_ROUNDS` con `process.env` |
| Arranque | `NestFactory.create`, `configureApp(app)`, `app.listen(PORT ?? 300X, '0.0.0.0')` | `main.ts` |
| Seguridad HTTP | `helmet()` + `enableCors({ origin: FRONTEND_ORIGIN ?? 'http://localhost:3000' })` + `ThrottlerGuard` global (100/min) | users-service |
| Health check | `@Controller() @Get('health') → { status: 'ok' }` | todos los servicios |
| IDs | `ObjectId` de MongoDB convertido a texto (`_id.toString()`) | `MongoUserRepository` |
| Seed | `OnApplicationBootstrap`, se omite si `NODE_ENV === 'production'`, idempotente | `SeedUsers` |
| Pruebas | Jest con `--experimental-vm-modules`; unitarias `*.spec.ts` junto al código; E2E en `test/*.e2e-spec.ts` con Supertest y `mongodb-memory-server`; nombres de prueba con el código del criterio (`CA-01`, `GW-03`) | users-service, api-gateway |

**JWT:** payload `{ sub, role }`, firmado con `JWT_SECRET`, 3600 s. Roles: `STUDENT`, `TEACHER`, `STAFF`.

---

## 5. Cómo el Gateway define rutas y valida el JWT

| Pieza | Comportamiento actual |
| --- | --- |
| `routes.config.ts` | Un objeto con una sola entrada: `'/api/auth/*': AUTH_SERVICE_URL ?? 'http://localhost:3001'`. Las demás rutas **no están preparadas**: solo hay un comentario. |
| `auth-proxy.controller.ts` | `@Controller('api/auth')` + `@All('{*path}')`. Proxy **escrito solo para autenticación**: reenvía a `${AUTH_SERVICE_URL}/auth${resto}` con `fetch`, copia las cabeceras (menos `host`, `content-length` y `connection`), agrega `x-forwarded-for`, timeout de 5 s y responde `503 AUTH_SERVICE_UNAVAILABLE` si el servicio no contesta. |
| Cuerpo de la petición | Se reenvía como `JSON.stringify(request.body)` → **no sirve para `multipart/form-data`**. |
| `gateway-auth.guard.ts` | Se aplica solo a ese controlador. Deja pasar `POST /api/auth/login`; todo lo demás exige `Bearer` con `sub` y `role`. |
| Rutas desconocidas | Las responde NestJS con su 404 por defecto: `{ message, error, statusCode }`, sin `code`. Hoy `/api/internal/x` y `/api/catalog/products` dan 404 de esa forma. |
| Otros | `helmet()` y CORS con `FRONTEND_ORIGIN`. No tiene throttler. No registra cuerpos de petición. |

---

## 6. Frontend: design system, rutas, puertos y adaptadores

### 6.1 Tokens CSS reales (`frontend/src/app/styles.css`, bloque `:root`)

| Token | Valor |
| --- | --- |
| `--white` | `#fff` |
| `--black` | `#0a0a0a` |
| `--gray-100` / `--gray-300` / `--gray-600` | `#f5f5f5` / `#d4d4d4` / `#525252` |
| `--red` | `#d90429` |
| `--red-hover` | `#a30320` |
| `--radius` | `12px` |
| `--shadow` | `0 8px 24px rgba(0,0,0,.12)` |
| `--display` | `'Manrope', 'DM Sans', system-ui, sans-serif` (texto: `'DM Sans'`) |

También hay colores escritos directamente en el CSS existente que no son tokens (por ejemplo el fondo del avatar `#f6e1d8` y fondos decorativos como `#efeee8` o `#e9ebda`). **No se tocan**; la regla de la guía prohíbe agregar colores **nuevos**.

### 6.2 «Componentes» del design system

**No existen componentes React** `Button`, `Input` ni `Card`. El design system son **clases CSS**:

| Rol | Clases |
| --- | --- |
| Botón primario rojo con hover | `button button-red` (hover: `--red-hover`, `translateY(-2px)`, sombra, 200 ms) |
| Botón negro | `button button-dark` |
| Botón secundario con borde | `button button-outline` (invierte en hover) |
| Campo de texto | `input-wrap` |
| Tarjeta de producto | `shop-card` |
| Botón editorial | `press-button` |

Todas las pantallas están en un solo archivo, `frontend/src/app/App.tsx`.

### 6.3 Rutas actuales

`/login` (pública) y, protegidas por `ProtectedRoute`: `/`, `/buscar`, `/recomendados`, `/producto/:id`, `/carrito`, `/pedidos` y `/pago` (sin `:orderId`).

### 6.4 Puertos y adaptadores del frontend

| Módulo | Puerto (archivo · interfaz) | Adaptador actual |
| --- | --- | --- |
| catalog | `ports/catalog.repository.ts` · `CatalogRepository` (`list`, `getById`) y tipo `Product` | `MockCatalogRepository` (8 productos) |
| search | `ports/search.repository.ts` · `SearchRepository` | `MockSearchRepository` |
| recommendations | `ports/recommendations.repository.ts` · `RecommendationsRepository` | `MockRecommendationsRepository` |
| cart | `ports/cart.repository.ts` · `CartRepository` y `CartLine` | `MemoryCartRepository` |
| orders | `ports/orders.repository.ts` · `OrdersRepository` y `OrderSummary` | `MockOrdersRepository` |
| payments | `ports/payment.repository.ts` · `PaymentRepository` y `CheckoutDetails` | `MockPaymentRepository` |

**Composición de dependencias:** cada adaptador exporta su instancia (`export const catalogRepository = new MockCatalogRepository()`) y `App.tsx` la importa directamente. `CartContext` crea su `MemoryCartRepository` internamente.

**Estado global:** `AuthContext` (`user`, `loading`, `signIn`, `signOut`) y `CartContext` (`items`, `count`, `subtotal`, `add`, `remove`, `clear`).

**Cliente HTTP:** `shared/api-client.ts` → `apiRequest<T>()`. Usa `VITE_API_URL` (por defecto `http://localhost:8080/api`), agrega `Authorization: Bearer` con el token guardado en `sessionStorage` bajo la clave `univalle.accessToken` y lanza un `Error` con `status` y `code`. **No redirige a `/login` ante un 401**; solo `AuthContext` limpia la sesión al cargar la página.

El tipo `Product` del mock (`category` como texto, `emoji`, `tone`, `rating`, `oldPrice`, `badge`) **no coincide** con el contrato de la guía (`sku`, `imageUrls`, `stock` y `category` como objeto).

---

## 7. Puertos de red y variables de entorno

| Servicio | Puerto | Publicado al host |
| --- | --- | --- |
| frontend (Nginx escucha en 8080 dentro del contenedor) | 3000 | Sí (`3000:8080`) |
| api-gateway | 8080 | Sí |
| users-service | 3001 | **Sí (`3001:3001`)**; la guía dice «como está hoy, no cambiar» |
| catalog-service | 3002 | No (`expose`) |
| orders-service | 3003 | No (`expose`) |
| users-db (MongoDB) | 27017 | No |

| Variable | Dónde se usa | Valor de desarrollo |
| --- | --- | --- |
| `JWT_SECRET` | users-service (`getOrThrow`) y api-gateway (`getOrThrow`) | Debe ser idéntico en ambos. Compose lo exige con `${JWT_SECRET:?…}`. |
| `MONGO_URI` (o `MONGODB_URI`) | users-service | `mongodb://users-db:27017/univalle_users` |
| `FRONTEND_ORIGIN` | users-service y api-gateway (CORS) | `http://localhost:3000` |
| `AUTH_SERVICE_URL` | api-gateway | `http://users-service:3001` |
| `BCRYPT_ROUNDS` | users-service | `12` |
| `PORT` | todos | según el servicio |
| `NODE_ENV` | users-service (seed) | `development` |
| `VITE_API_URL` | frontend (en tiempo de compilación) | `http://localhost:8080/api` |

Hay un solo `.env.example` en la raíz; no hay `.env.example` por servicio.

---

## 8. Docker Compose actual

| Aspecto | Estado |
| --- | --- |
| Servicios | `users-db`, `users-service` (alias de red `auth-service`), `catalog-service`, `orders-service`, `api-gateway` y `frontend` |
| Volúmenes | `users-db-data` |
| Contexto de build | **La raíz del repositorio** (`context: .`) con `dockerfile: services/<servicio>/Dockerfile` |
| Dockerfiles | Multi-stage sobre `node:24-bookworm-slim`. **Cada Dockerfile copia el `package.json` de todos los workspaces** y luego hace `npm ci --workspace <servicio>`. |
| Healthchecks | Servicios Node con `node -e "fetch('http://127.0.0.1:<puerto>/health')…"`; MongoDB con `mongosh … ping` |
| Arranque | `users-service` espera a `users-db` sano; el Gateway espera a `users-service` sano; el frontend espera al Gateway sano |

**Impacto:** al agregar `payments-service` como workspace, el `package-lock.json` lo incluirá, y los Dockerfiles existentes que no copien su `package.json` podrían fallar en `npm ci`. Habrá que revisarlo en la Fase 9.

---

## 9. Estado de catalog-service y orders-service

Ambos son esqueletos NestJS con `main.ts` y un módulo que solo tiene `HealthController`. No tienen capas, base de datos, `README.md`, `jest.config.js` ni pruebas. Escuchan en `0.0.0.0` en los puertos 3002 y 3003.

---

## 10. Diferencias entre la guía y el repositorio

Regla 12 de la guía: **nombres y convenciones** → manda el repositorio; **comportamiento y contratos de API** → manda la guía.

| # | La guía dice | El repositorio tiene | Decisión |
| --- | --- | --- | --- |
| D1 | `auth-service` | `services/users-service`, servicio Compose `users-service` con alias `auth-service` | Se conserva `users-service`. Los servicios nuevos lo llaman por `http://users-service:3001` o por el alias. |
| D2 | En `routes.config.ts` las rutas futuras «ya están preparadas sin activar» | Solo existe `/api/auth/*`; el proxy está escrito para autenticación | En la Fase 8 se generaliza el proxy para que lea `routes.config.ts`, sin cambiar el comportamiento de `/api/auth/*`. |
| D3 | El proxy reenvía `multipart/form-data` sin alterarlo | El proxy serializa el cuerpo con `JSON.stringify` | En la Fase 8, las rutas nuevas reenvían el cuerpo original. Hay que cuidar que `/api/auth` siga funcionando igual. |
| D4 | Componentes `Button`, `Input` y `Card` | Clases CSS (`button button-red`, `input-wrap`, `shop-card`) y un solo `App.tsx` | Los componentes nuevos reutilizan esas clases. Si se extraen componentes, se hace sin cambiar estilos. |
| D5 | Módulo `cart-orders` | Módulos separados `cart` y `orders` | Se conservan `cart` y `orders`. |
| D6 | El puerto del catálogo sirve para la API real | El tipo `Product` del mock no coincide con el contrato | El adaptador HTTP mapea la respuesta, o se amplía el puerto sin borrar el mock. Se decide en la spec `03-frontend/spec.v2.md`. |
| D7 | Ante un 401, limpiar sesión y redirigir «comportamiento ya establecido» | `api-client.ts` no redirige | Se implementa en el cliente HTTP en la Fase 10. |
| D8 | ESLint, Prettier, Vitest y React Testing Library | No están instalados | Se agregan solo en los paquetes nuevos y en el frontend cuando se necesiten, y se justifican en `EJECUCION_Y_ARQUITECTURA.md`. |
| D9 | Error de servicio caído `503 SERVICE_UNAVAILABLE` | El Gateway responde `503 AUTH_SERVICE_UNAVAILABLE` para auth | Se conserva el de auth; las rutas nuevas usan `SERVICE_UNAVAILABLE`. |
| D10 | Rutas desconocidas y `/api/internal/*` → 404 con `{ code, message }` | 404 por defecto de NestJS sin `code` | Bloqueo explícito de `/api/internal/*` en la Fase 8. |
| D11 | `docker-compose` con `build: ./services/x` y `env_file` por servicio | Contexto en la raíz del monorepo y un solo `.env` | Se sigue la convención del repositorio (contexto raíz). Los `.env.example` por servicio se agregan según la guía. |
| D12 | Ruta `/pago` | Existe `/pago` sin `:orderId` (checkout simulado) | En la Fase 11 pasa a `/pago/:orderId`; `/pago` sin id redirige a `/pedidos`. |
| D13 | Sección 3.1: todo el trabajo en `feature/entrega-2`. Sección 15: `develop` y una rama por servicio | — | Pendiente de decisión del equipo (sección 12). Mientras tanto se trabaja en `feature/entrega-2`. |

---

## 11. Riesgos y bloqueos detectados

| # | Riesgo | Impacto | Propuesta |
| --- | --- | --- | --- |
| R1 | **Docker no está instalado** en el equipo de la auditoría | No se pueden verificar los puntos 5 y 6 del regression gate, el smoke test ni la Definition of Done | Instalar Docker Desktop antes de la Fase 9. Hasta entonces, el gate se corre sin el punto 5. |
| R2 | **La prueba E2E CA-05 de users-service falla** (`expected 200, got 401`) | El punto 1 del regression gate pide «100 % en verde» | El `TestTokenService` de `test/auth.e2e-spec.ts` siempre devuelve `sub: '66f000000000000000000001'`, que no es el `_id` que MongoDB le asigna a la usuaria del seed. Es un error de la prueba: la aplicación real responde 200 en `/api/auth/me`. Corregirlo exige tocar un archivo de users-service (solo la prueba, no la lógica). **Requiere aprobación del equipo.** |
| R3 | No existe el tag `v0.1.0` | `verify-comments-only.mjs` (Fase 12) compara contra él | Usar el commit `b90cd67` como base, o crear el tag `v0.1.0` sobre él (decisión del equipo; es un cambio visible en GitHub). |
| R4 | `jq` no está instalado en Git Bash | `scripts/smoke-test.sh` lo usa | Instalarlo o documentar la alternativa en el script, como permite la guía. |
| R5 | Los Dockerfiles copian el `package.json` de cada workspace | Agregar `payments-service` puede romper `npm ci` en las imágenes existentes | Revisar en la Fase 9; si hay que tocar los Dockerfiles existentes, el cambio es aditivo (una línea `COPY`). |
| R6 | La rama remota `origin/Entrega_2` contiene archivos ajenos (`Microsoft.Services.Store.winmd`, PDFs de la guía) y un `services/auth-service` duplicado | Confusión al integrar | No usarla como base. |
| R7 | La rama `docs/comentarios-y-guia` (comentarios en la Entrega 1) no usa el formato `PROPÓSITO:` / `CAPA:` / `SE CONECTA CON:` / `LIBRERÍAS:` que exige la sección 13 | `check-guide-comments.sh` fallaría | Rehacer esos comentarios en la Fase 12, en `feature/comentarios-guia`, reutilizando el contenido. |

---

## 12. Decisiones pendientes del equipo

1. **Estrategia de ramas:** una sola `feature/entrega-2` (sección 3.1) o `develop` + `feature/catalog-*`, `feature/orders-*`, etc. (sección 15).
2. **Corregir la prueba CA-05** de users-service (R2).
3. **Base para la Fase 12:** crear el tag `v0.1.0` en `b90cd67` o usar el commit directamente (R3).
4. **Claves de Jira** (`UVS-xx`) para los commits y PR.
5. **Quién instala Docker Desktop** y cuándo (R1).

## Desviaciones registradas durante la implementación (Entrega 2)

| Tema | Lo que pide la guía | Lo implementado | Motivo |
|---|---|---|---|
| Límite de pagos | `@nestjs/throttler` | `PaymentRateLimitGuard` propio (10 POST/min por IP) en payments-service | Jest no carga `@nestjs/throttler` con NestJS 12 (mismo problema que en catalog/orders). |
| Variables en Compose | `env_file: ./services/<svc>/.env` | `environment:` con `JWT_SECRET` e `INTERNAL_API_KEY` tomados del `.env` de la raíz | Un solo lugar para los secretos compartidos (deben ser iguales en todos) y `docker compose up` no falla si falta el `.env` de un servicio. |
| Build en Compose | `build: ./services/<svc>` | `context: .` + `dockerfile: services/<svc>/Dockerfile` | Es un monorepo con npm workspaces: el build necesita el `package-lock.json` de la raíz (mismo patrón de la Entrega 1). |
| Smoke test | `curl` + `jq` | `curl` + `node` | `jq` no viene en Windows/Git Bash; `node` ya es requisito del proyecto. |
| Docker | Validar con `docker compose up --build` | Validado de forma estática (YAML, 10 servicios, dependencias) y con el smoke test contra los servicios en local | Docker no está instalado en el equipo de desarrollo (riesgo R1). Falta correrlo con Docker en otro equipo. |
