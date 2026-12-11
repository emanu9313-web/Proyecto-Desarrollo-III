# payments-service

Microservicio de **pagos** de Univalle Shop con una **pasarela simulada**.

> **Pasarela simulada — proyecto académico. No ingreses datos reales.** No mueve dinero ni se conecta a bancos.

Especificación: [`specs/06-payments-service`](../../specs/06-payments-service/spec.md).

| Dato | Valor |
| --- | --- |
| Puerto | 3004 (solo red interna de Docker; el navegador entra por el Gateway en `/api/payments/*`) |
| Base de datos | `payments-db` (MongoDB), colección `payments` |
| Depende de | `orders-service` por REST interno (`/internal/orders/*` con `X-Internal-Key`) |
| Datos de tarjeta | Solo se guardan la marca y los últimos 4 dígitos. Nunca el número, el vencimiento, el CVV ni el titular |

## Arquitectura (Clean Architecture + hexagonal)

```
src/
├── domain/            Money, CardNumber (Luhn), CardExpiry, Cvv, PaymentStatus · Payment · errores de negocio
├── application/       payments.ports.ts (puertos) · vistas · ProcessPayment, GetPayment, ListPaymentsByOrder, GetPaymentMethods
├── infrastructure/
│   ├── persistence/   esquema con índice único parcial (un APPROVED por pedido) y MongoPaymentRepository
│   ├── processor/     SimulatedPaymentProcessor: tarjetas y bancos de prueba, latencia configurable
│   ├── clients/       HttpOrdersGateway: fetch con timeout, un reintento y traducción de errores
│   ├── http/          PaymentsController, DTO y filtro de errores (nunca devuelve el body)
│   ├── security/      JwtAuthGuard, @CurrentUser, PaymentRateLimitGuard (10 POST/min por IP)
│   ├── system/        UUID, referencia PAY-XXXXXXXX, reloj y SafeLogger (enmascara datos de tarjeta)
│   └── config/        validación de variables de entorno al arrancar
├── payments-core.module.ts   raíz de composición: puerto → adaptador
├── payments.module.ts        core + límite global de peticiones
├── configure-app.ts          logger seguro, helmet, CORS, validación y errores
└── main.ts
```

## Pago (saga con compensación)

1. Valida los datos con los value objects. Si fallan → `400`, sin red ni base de datos.
2. Consulta el pedido en Pedidos. El **monto siempre es el total del pedido**: el cliente nunca lo envía.
3. Cobra en la pasarela simulada. Rechazado → `402`; error → `503`. El intento queda guardado.
4. Aprobado → guarda el pago **antes** de avisar a Pedidos. El índice único parcial impide un segundo aprobado
   (si choca: reembolso y `409 ORDER_ALREADY_PAID`).
5. Pide a Pedidos marcar el pedido `PAID`. Si no puede (caído, o cancelado entre medias) → **reembolso simulado
   automático**, el pago queda `REFUNDED` y se responde el error.

## Tarjetas y bancos de prueba

| Tarjeta | Resultado |
| --- | --- |
| 4242 4242 4242 4242 (Visa) · 5555 5555 5555 4444 (Mastercard) | Aprobada |
| 4000 0000 0000 0002 | Rechazada (`CARD_DECLINED`) |
| 4000 0000 0000 9995 | Rechazada (`INSUFFICIENT_FUNDS`) |
| 4000 0000 0000 0119 | Error de pasarela (`PROCESSING_ERROR`) |
| Cualquier otra Visa/Mastercard válida (Luhn) | Aprobada |

PSE: `BANCO_APROBADO` (aprobado), `BANCO_RECHAZADO` (`PSE_REJECTED`), `BANCO_ERROR` (`PROCESSING_ERROR`).
Cualquier vencimiento futuro y CVV de 3 dígitos.

## Variables de entorno

Copia `.env.example` como `.env` en esta carpeta. Obligatorias: `MONGO_URI`, `JWT_SECRET` (igual al de users-service),
`INTERNAL_API_KEY` (igual en catálogo, pedidos y pagos) y `ORDERS_SERVICE_URL`. Opcionales: `ORDERS_TIMEOUT_MS` (3000)
y `SIMULATED_LATENCY_MS` (800).

## Cómo correrlo sin Docker

```bash
cp services/payments-service/.env.example services/payments-service/.env   # y ajusta MONGO_URI, JWT_SECRET, ORDERS_SERVICE_URL
npm run dev:payments
```

Necesita MongoDB en `127.0.0.1:27017` y orders-service corriendo.

## Pruebas

```bash
cd services/payments-service
npm test          # unitarias (dominio, casos de uso, adaptadores) + E2E CA-P01 a CA-P15
npm run test:cov  # cobertura de domain y application (mínimo 80 %)
```

Las E2E usan un MongoDB temporal (con el índice único real), la pasarela simulada sin latencia y Pedidos simulado.
CA-P15 captura toda la salida de logs y comprueba que no aparezca ningún número de tarjeta ni CVV.

## Endpoints (vía Gateway como `/api/payments/...`, todos con JWT)

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/payments` | pagar un pedido propio (`method: CARD` con `card`, o `PSE` con `pse`). Máx. 10 por minuto por IP |
| GET | `/payments/methods` | métodos, bancos y tarjetas de prueba, y el aviso de simulación |
| GET | `/payments/order/:orderId` | intentos de pago del pedido (solo los del usuario) |
| GET | `/payments/:id` | detalle de un pago propio |
| GET | `/health` | estado (sin JWT) |

```json
{ "orderId": "…", "method": "CARD",
  "card": { "holderName": "ANA GOMEZ", "number": "4242 4242 4242 4242", "expMonth": 12, "expYear": 2030, "cvv": "123" } }
```
