# Guía para entender Univalle Shop

Esta guía explica cómo está organizado el proyecto, qué hace cada pieza y en qué orden leer el código. Está pensada para que cualquier integrante del equipo pueda ubicarse rápido, aunque no haya escrito esa parte.

> Todos los archivos de código tienen al inicio un comentario que explica su responsabilidad. Esta guía es el mapa; los comentarios son el detalle.

---

## 1. ¿Qué es el proyecto?

Una tienda virtual **exclusiva para la comunidad de la Universidad del Valle**: estudiantes, docentes y personal administrativo. Solo se puede entrar con un correo `@correounivalle.edu.co`.

El curso exige:

- **Microservicios**: cada parte del negocio es un servicio independiente con su propia base de datos.
- **Arquitectura hexagonal** (puertos y adaptadores) dentro de cada servicio.
- **Principios SOLID**.
- **Tecnologías**: NestJS (backend), React (frontend), MongoDB y Docker Compose.
- **SDD** (Spec-Driven Development): primero se escribe la especificación y luego el código.

---

## 2. Estado actual (Entrega 1)

| Parte | Estado | Dónde |
| --- | --- | --- |
| Inicio de sesión y usuario actual | ✅ **Funciona con backend real** | `services/users-service` |
| API Gateway | ✅ Funciona, pero solo enruta `/api/auth/*` | `services/api-gateway` |
| Catálogo, búsqueda, recomendados, carrito, pedidos, pago | 🟡 **Pantallas completas con datos simulados (mock)** | `frontend/src/modules/*` |
| catalog-service y orders-service | ⚪ Solo esqueleto: responden `GET /health` | `services/catalog-service`, `services/orders-service` |
| payments, search, recommendation (backend) | ⚪ Todavía no existen | — |
| Registro de usuarios | ⚪ Se decidió dejarlo para la Entrega 2 | ver `specs/00-constitution.md` |

---

## 3. Mapa de carpetas

```
Proyecto-Desarrollo-III/
├── specs/                     ← Especificaciones SDD (léelas antes que el código)
│   ├── 00-constitution.md     ← Reglas del proyecto y alcance de la entrega
│   ├── 01-auth-service/       ← spec, plan y tareas del servicio de autenticación
│   ├── 02-api-gateway/spec.md
│   └── 03-frontend/spec.md
├── services/
│   ├── users-service/         ← Autenticación (el servicio más completo: úsalo de ejemplo)
│   ├── api-gateway/           ← Puerta de entrada única al backend
│   ├── catalog-service/       ← Esqueleto
│   └── orders-service/        ← Esqueleto
├── frontend/                  ← React + Vite + TypeScript
├── docs/                      ← Esta guía
├── docker-compose.yml         ← Levanta todos los contenedores
├── .env.example               ← Variables de entorno (cópialo como .env)
└── package.json               ← Monorepo: npm workspaces (services/* y frontend)
```

El repositorio es un **monorepo con npm workspaces**: un solo `npm install` en la raíz instala las dependencias de todos los servicios y del frontend.

---

## 4. Cómo viaja una petición

```
 Navegador (React, puerto 3000)
        │  POST /api/auth/login  { email, password }
        ▼
 API Gateway (puerto 8080)
   1. CORS: ¿viene del frontend permitido?
   2. GatewayAuthGuard: el login es público → pasa
   3. AuthProxyController reenvía a users-service
        │  POST /auth/login
        ▼
 users-service (puerto 3001)
   4. ValidationPipe valida el cuerpo contra LoginDto
   5. AuthController revisa el límite de intentos por IP
   6. LoginUseCase: valida dominio → busca usuario → compara bcrypt → firma JWT
   7. MongoUserRepository consulta la colección "users"
        │
        ▼
 MongoDB (users-db)
```

La respuesta (`accessToken`, `expiresIn` y `user`) vuelve por el mismo camino. El frontend guarda el token y, en cada petición siguiente, lo envía como `Authorization: Bearer <token>`. El Gateway verifica ese token **antes** de reenviar las rutas protegidas, como `GET /api/auth/me`.

---

## 5. Arquitectura hexagonal, explicada con users-service

La idea es que **la lógica de negocio no dependa de la tecnología**. Se divide en tres capas y las dependencias solo apuntan hacia adentro:

```
infrastructure  ──►  application  ──►  domain
 (NestJS, Mongo,      (casos de uso       (reglas de negocio,
  bcrypt, JWT, HTTP)   + puertos)          TypeScript puro)
```

| Capa | Qué contiene | Archivos en users-service |
| --- | --- | --- |
| **Dominio** | Entidades, value objects y errores de negocio. No importa NestJS ni Mongoose. | `domain/entities/user.entity.ts`, `domain/value-objects/email.vo.ts`, `domain/errors/auth.errors.ts` |
| **Aplicación** | Casos de uso (lo que el sistema *hace*) y **puertos** (interfaces de lo que necesita). | `application/use-cases/login.use-case.ts`, `application/use-cases/get-current-user.use-case.ts`, `application/ports/auth.ports.ts` |
| **Infraestructura** | **Adaptadores**: implementaciones concretas de los puertos y la entrada HTTP. | `infrastructure/http/*` (entrada), `infrastructure/persistence/*` (MongoDB), `infrastructure/security/*` (bcrypt, JWT, intentos) |

**Puertos y adaptadores en este servicio:**

| Puerto (interfaz) | Adaptador (implementación) | Qué hace |
| --- | --- | --- |
| `UserRepository` | `MongoUserRepository` | Guardar y buscar usuarios en MongoDB |
| `PasswordHasher` | `BcryptPasswordHasher` | Cifrar y comparar contraseñas |
| `TokenService` | `JwtTokenService` | Firmar y verificar JWT |

La conexión entre ambos se hace en un solo lugar, **`auth.module.ts`** (la "raíz de composición"). Por eso las pruebas pueden reemplazar MongoDB o bcrypt por dobles en memoria sin tocar el caso de uso.

### SOLID en el código

| Principio | Ejemplo |
| --- | --- |
| **S** Responsabilidad única | `LoginUseCase` solo inicia sesión; `AuthController` solo traduce HTTP; `LoginAttempts` solo cuenta fallos. |
| **O** Abierto/cerrado | Para cambiar MongoDB por otra base se crea otro adaptador; el caso de uso no se modifica. |
| **L** Sustitución de Liskov | Cualquier clase que implemente `UserRepository` (Mongo o la de prueba) funciona igual en `LoginUseCase`. |
| **I** Segregación de interfaces | Puertos pequeños y específicos: `PasswordHasher` y `TokenService` por separado. |
| **D** Inversión de dependencias | `LoginUseCase` depende de interfaces (`UserRepository`…), no de Mongoose ni bcrypt. |

---

## 6. Orden recomendado para leer el código

### Backend (users-service)

1. `specs/01-auth-service/spec.md`: qué debe hacer el servicio y sus criterios de aceptación (CA-01 a CA-08).
2. `domain/value-objects/email.vo.ts`: la regla del correo institucional.
3. `domain/entities/user.entity.ts` y `domain/errors/auth.errors.ts`.
4. `application/ports/auth.ports.ts`: qué necesita el núcleo.
5. `application/use-cases/login.use-case.ts`: el corazón del servicio.
6. `infrastructure/http/auth.controller.ts` y `login.dto.ts`: cómo entra la petición.
7. `infrastructure/persistence/*` y `infrastructure/security/*`: los adaptadores.
8. `auth.module.ts`: cómo se conecta todo.
9. Las pruebas: `*.spec.ts` (unitarias) y `test/auth.e2e-spec.ts` (de punta a punta).

### API Gateway

`main.ts` → `routes.config.ts` → `gateway-auth.guard.ts` → `auth-proxy.controller.ts`.

### Frontend

1. `src/main.tsx`: monta la app con el enrutador, la sesión y el carrito.
2. `src/app/App.tsx`: lista de rutas al inicio del archivo y cada pantalla como función.
3. `src/app/AuthContext.tsx`: la única parte conectada al backend real.
4. `src/app/CartContext.tsx`: estado del carrito.
5. `src/modules/*/ports` y `src/modules/*/adapters`: de dónde salen los datos.
6. `src/shared/api-client.ts`: cliente HTTP hacia el Gateway.

---

## 7. El frontend también usa puertos y adaptadores

Cada módulo de `frontend/src/modules/` tiene:

- `ports/*.repository.ts`: la interfaz que usan las pantallas (por ejemplo `CatalogRepository.list()`).
- `adapters/*.ts`: la implementación. Hoy todas son **mock** (datos fijos en el código), excepto la autenticación.

Cuando exista el backend de un módulo, se crea un adaptador HTTP que implemente el mismo puerto usando `apiRequest()`. Luego se cambia la línea `export const xxxRepository = new ...` del adaptador. **Las pantallas no necesitan cambios.**

| Módulo | Adaptador actual | Backend futuro |
| --- | --- | --- |
| catalog | `MockCatalogRepository` (8 productos fijos) | catalog-service |
| search | `MockSearchRepository` (filtra el catálogo mock) | search-service |
| recommendations | `MockRecommendationsRepository` (ordena por valoración) | recommendation-service |
| cart | `MemoryCartRepository` (en memoria, se pierde al recargar) | orders-service |
| orders | `MockOrdersRepository` (lista vacía) | orders-service |
| payments | `MockPaymentRepository` (no cobra) | payments-service |

---

## 8. Cómo ejecutar el proyecto

### Con Docker (forma oficial)

```bash
cp .env.example .env      # luego cambia JWT_SECRET por una cadena larga y aleatoria
docker compose up --build
```

- Frontend: http://localhost:3000
- Gateway: http://localhost:8080 (salud en `/health`)

### Sin Docker (desarrollo)

Se necesita Node.js 24 y un MongoDB corriendo en `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env
```

En el `.env` cambia:
- `MONGO_URI=mongodb://127.0.0.1:27017/univalle_users`
- `AUTH_SERVICE_URL=http://localhost:3001`

Luego ejecuta cada comando en una terminal distinta:

```bash
npm run dev:users       # users-service en :3001
npm run dev:gateway     # gateway en :8080
npm run dev:frontend    # frontend (Vite)
```

Para que CORS funcione, el frontend debe abrirse en el mismo origen que `FRONTEND_ORIGIN` (por defecto `http://localhost:3000`). Para eso:

```bash
npm run dev --workspace @univalle/frontend -- --port 3000
```

### Usuarios de prueba

Los crea automáticamente el seed en desarrollo. Todos usan la contraseña `Univalle2026*`:

| Rol | Correo |
| --- | --- |
| Estudiante | `ana.gomez@correounivalle.edu.co` |
| Docente | `carlos.ruiz@correounivalle.edu.co` |
| Administrativo | `marta.diaz@correounivalle.edu.co` |

### Pruebas

```bash
npm test          # pruebas de todos los workspaces
npm run build     # compila todo
```

Las pruebas E2E de users-service levantan un MongoDB temporal con `mongodb-memory-server`. La primera vez descargan el binario de MongoDB (~600 MB).

---

## 9. Seguridad implementada

- Solo correos `@correounivalle.edu.co`. Se valida en el frontend, en el DTO y en el dominio.
- Contraseñas cifradas con **bcrypt**; nunca se guardan ni se devuelven en claro.
- Sesión con **JWT** de 1 hora, firmado con `JWT_SECRET` (compartido entre users-service y Gateway).
- Mismo mensaje para "usuario no existe" y "contraseña incorrecta": no revela qué cuentas existen.
- Máximo **5 intentos fallidos por minuto por IP** (responde 429), más un límite general de 100 peticiones por minuto.
- **Helmet** (cabeceras seguras) y **CORS** restringido al frontend.
- Validación estricta: se rechazan campos inesperados en el cuerpo de las peticiones.
- Los secretos viven en `.env`, que no se sube a GitHub.

---

## 10. Cómo agregar un microservicio nuevo (ej. catálogo real)

1. **Especificar**: crea `specs/04-catalog-service/spec.md` con requisitos y criterios Dado/Cuando/Entonces.
2. **Dominio**: en `services/catalog-service/src/domain/` crea la entidad `Product`, sus value objects y errores.
3. **Aplicación**: en `application/ports/` define `ProductRepository`; en `application/use-cases/` crea `ListProductsUseCase`, `GetProductUseCase`, etc.
4. **Infraestructura**: crea el esquema y repositorio Mongo en `infrastructure/persistence/` y el controlador en `infrastructure/http/`.
5. **Composición**: conecta puertos y adaptadores en el módulo, igual que `users-service/src/auth.module.ts`.
6. **Base de datos propia**: agrega un `catalog-db` en `docker-compose.yml` y su `MONGO_URI`.
7. **Gateway**: agrega la ruta en `routes.config.ts` y un controlador proxy similar a `auth-proxy.controller.ts`.
8. **Frontend**: crea un adaptador HTTP para `CatalogRepository` y úsalo en lugar del mock.
9. **Pruebas**: unitarias de los casos de uso y E2E de los endpoints.

---

## 11. Glosario rápido

| Término | Significado |
| --- | --- |
| **Microservicio** | Aplicación pequeña e independiente responsable de una sola parte del negocio, con su propia base de datos. |
| **API Gateway** | Punto de entrada único: recibe todas las peticiones del frontend y las reenvía al servicio correcto. |
| **Puerto** | Interfaz que declara lo que el núcleo necesita (por ejemplo, "guardar un usuario"). |
| **Adaptador** | Implementación concreta de un puerto (por ejemplo, guardarlo en MongoDB). |
| **Caso de uso** | Una acción del sistema (por ejemplo, "iniciar sesión"). |
| **Value Object** | Objeto que se define por su valor y garantiza que siempre es válido (por ejemplo, `Email`). |
| **DTO** | Clase que define la forma de los datos que llegan por HTTP. |
| **Guard** | Componente de NestJS que decide si una petición puede continuar (por ejemplo, si trae un token válido). |
| **JWT** | Token firmado que prueba quién es el usuario sin consultar la base en cada petición. |
| **Seed** | Datos iniciales que se cargan automáticamente para poder probar. |
| **Mock** | Datos o implementación simulada que reemplaza temporalmente al backend real. |
| **SDD** | Spec-Driven Development: especificar primero, implementar después. |
