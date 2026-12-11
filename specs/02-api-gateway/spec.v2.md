# Especificación v2 (enmienda): API Gateway

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo. Complementa a `spec.md` (Entrega 1), que sigue vigente.

## Propósito

Ampliar el Gateway para enrutar catálogo, pedidos y pagos **sin cambiar** lo que ya hace con `/api/auth/*`: validación de JWT, CORS, timeout de 5 s y respuesta `503`.

## Diferencia con la guía

La guía supone que `routes.config.ts` ya tiene las rutas futuras «preparadas sin activar». En el repositorio solo existe `/api/auth/*` y el proxy (`AuthProxyController`) está escrito para autenticación y serializa el cuerpo con `JSON.stringify`, lo que impide reenviar `multipart/form-data`. Por eso esta enmienda incluye **generalizar el proxy** (ver `docs/baseline.md`, D2 y D3), manteniendo idéntico el comportamiento de `/api/auth/*`.

## Tabla de enrutamiento

| Prefijo público | Destino | Notas |
| --- | --- | --- |
| `/api/auth/*` | `http://users-service:3001/auth/*` | Existente, no se modifica su comportamiento |
| `/api/catalog/*` | `http://catalog-service:3002/catalog/*` | Requiere JWT, excepto `GET /api/catalog/uploads/*` |
| `/api/orders/*` | `http://orders-service:3003/orders/*` | Requiere JWT |
| `/api/payments/*` | `http://payments-service:3004/payments/*` | Requiere JWT |

Variables nuevas: `CATALOG_SERVICE_URL`, `ORDERS_SERVICE_URL`, `PAYMENTS_SERVICE_URL`.

## Requisitos y aceptación

- **GW-07:** las rutas nuevas se definen en `routes.config.ts` y un único mecanismo de proxy las atiende: conserva método, ruta, query, cabeceras necesarias y cuerpo, y devuelve tal cual el código, el tipo de contenido y el cuerpo del servicio.
- **GW-08:** lista blanca de rutas sin JWT: `POST /api/auth/login`, `GET /health` y `GET /api/catalog/uploads/*` (un `<img>` no puede enviar `Authorization`). El resto de `/api/*` exige un JWT válido con `sub` y `role`; si no, `401` sin llamar al servicio.
- **GW-09:** cualquier ruta `/api/internal/*` responde `404 { statusCode, code: "NOT_FOUND", message }`. Los endpoints `/internal/*` de los servicios nunca se enrutan.
- **GW-10:** el proxy reenvía `multipart/form-data` sin alterarlo y respeta `Content-Length` (subida de imágenes del catálogo).
- **GW-11:** si el servicio de destino no responde en 5 s, `503 { statusCode: 503, code: "SERVICE_UNAVAILABLE", message }`. La caída de un servicio no afecta a los demás. Para `/api/auth/*` se conserva el código existente `AUTH_SERVICE_UNAVAILABLE`.
- **GW-12:** el Gateway no registra en logs el body de `POST /api/payments` ni de `POST /api/auth/login`.
- **GW-13:** el login sigue funcionando exactamente igual (GW-01 a GW-06 de `spec.md` siguen en verde).

## Verificación

Pruebas del Gateway: cada ruta nueva enruta al destino correcto; `/api/internal/x` → `404`; sin JWT → `401`; `GET /api/catalog/uploads/x` sin JWT pasa; servicio caído → `503`; `multipart/form-data` llega intacto; y las pruebas GW-01 a GW-06 siguen en verde.
