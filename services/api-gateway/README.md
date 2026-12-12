# API Gateway

Gateway NestJS: única puerta de entrada del navegador. Valida el JWT y enruta cada prefijo `/api/*` a su
microservicio con **un único mecanismo de proxy** (`src/proxy.ts`), definido en `src/routes.config.ts`.
Especificación: [`spec.md`](../../specs/02-api-gateway/spec.md) (Entrega 1) y [`spec.v2.md`](../../specs/02-api-gateway/spec.v2.md) (Entrega 2).

## Enrutamiento

| Prefijo público | Destino | JWT |
| --- | --- | --- |
| `/api/auth/*` | `AUTH_SERVICE_URL` → `/auth/*` (users-service) | Sí, salvo `POST /api/auth/login` |
| `/api/catalog/*` | `CATALOG_SERVICE_URL` → `/catalog/*` | Sí, salvo `GET /api/catalog/uploads/*` (imágenes) |
| `/api/orders/*` | `ORDERS_SERVICE_URL` → `/orders/*` | Sí |
| `/api/payments/*` | `PAYMENTS_SERVICE_URL` → `/payments/*` | Sí |
| `/api/internal/*` | — | Siempre `404`: los endpoints internos nunca se enrutan |

- Conserva método, ruta, query, cabeceras y cuerpo; devuelve tal cual el código, el tipo de contenido y el cuerpo.
- `multipart/form-data` (subida de imágenes) se reenvía byte a byte, sin alterarlo.
- La IP del cliente viaja en `X-Forwarded-For` (la pone el Gateway; los servicios la usan para sus límites por IP).
- Si un servicio no responde en 5 s → `503 SERVICE_UNAVAILABLE` (para auth se conserva `AUTH_SERVICE_UNAVAILABLE`).
  La caída de un servicio no afecta a los demás.
- No registra en logs el cuerpo de las peticiones (contraseñas, datos de tarjeta).

## Variables

| Variable | Propósito | Ejemplo local |
| --- | --- | --- |
| `PORT` | Puerto HTTP | `8080` |
| `AUTH_SERVICE_URL` | URL interna de users-service | `http://localhost:3001` |
| `CATALOG_SERVICE_URL` | URL interna de catalog-service | `http://localhost:3002` |
| `ORDERS_SERVICE_URL` | URL interna de orders-service | `http://localhost:3003` |
| `PAYMENTS_SERVICE_URL` | URL interna de payments-service | `http://localhost:3004` |
| `JWT_SECRET` | Debe coincidir con users-service | secreto aleatorio local |
| `FRONTEND_ORIGIN` | Origen CORS | `http://localhost:3000` |

Sin las variables de catálogo, pedidos y pagos se usan los valores de la columna «Ejemplo local».

## Endpoints propios

- `GET /health`: salud del Gateway (sin JWT y sin llamar a ningún servicio).

## Pruebas

```bash
cd services/api-gateway
npm test   # GW-01 a GW-06 (test/gateway.e2e-spec.ts) y GW-07 a GW-13 (test/gateway-v2.e2e-spec.ts)
```
