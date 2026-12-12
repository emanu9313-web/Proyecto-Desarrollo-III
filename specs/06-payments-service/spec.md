# Especificación: servicio de pagos (pasarela simulada)

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Qué es (y qué no es)

Una **pasarela de pagos simulada** para un proyecto académico. No mueve dinero real ni se conecta a bancos ni a redes de tarjetas. El resultado de cada pago es **determinístico**: depende de la tarjeta de prueba o del banco de prueba elegido. La interfaz siempre muestra el aviso: **«Pasarela simulada — proyecto académico. No ingreses datos reales.»**

- Puerto: **3004**. Base de datos propia: **`payments-db`**. No se publica al host.
- Ruta pública vía Gateway: `/api/payments/*` → `http://payments-service:3004/payments/*`.
- Fuera de alcance: pasarela real, antifraude, 3-D Secure, conciliación bancaria y reembolsos manuales de pedidos pagados.

## Requisitos funcionales

- **RF-P01:** pagar un pedido propio en estado `PENDING_PAYMENT` con método `CARD` (tarjeta) o `PSE` (banco simulado).
- **RF-P02:** el monto siempre lo define Pedidos; el cliente nunca envía el monto.
- **RF-P03:** el resultado (aprobado, rechazado o error) lo decide la pasarela simulada con las reglas de esta spec.
- **RF-P04:** si el pago se aprueba, `payments-service` marca el pedido como `PAID` llamando al endpoint interno de Pedidos; si no puede, hace un **reembolso simulado automático** (compensación).
- **RF-P05:** consultar un pago por `id` y los intentos de pago de un pedido.
- **RF-P06:** listar los métodos de pago disponibles y los bancos de prueba.
- **RF-P07:** no guardar ni registrar en logs datos sensibles: solo marca y últimos 4 dígitos.
- **RF-P08:** anti doble cobro: máximo un pago `APPROVED` por pedido.
- **RF-P09:** `GET /health` devuelve `200 { "status": "ok" }`.

## Dominio

| Elemento | Reglas |
| --- | --- |
| `Payment` | `id` (UUID), `reference` (`PAY-` + 8 caracteres alfanuméricos en mayúscula), `orderId`, `userId`, `amount: Money`, `method`, `status`, `cardBrand?`, `cardLast4?`, `bankCode?`, `authorizationCode?` (6 dígitos simulados), `failureCode?`, `createdAt`, `processedAt?`, `refundedAt?`. |
| `PaymentMethod` | `CARD` \| `PSE`. |
| `PaymentStatus` | `APPROVED`, `DECLINED`, `FAILED`, `REFUNDED`. Única transición permitida: `APPROVED → REFUNDED`. |
| `Money` (VO) | Entero mayor que 0, COP (copia propia del servicio; no se comparte código entre servicios). |
| `CardNumber` (VO) | Se quitan espacios y guiones; 13 a 19 dígitos; algoritmo de Luhn; solo VISA (empieza en 4) y MASTERCARD (51–55 o 2221–2720). Expone `brand` y `last4`. **El número completo nunca se persiste.** |
| `CardExpiry` (VO) | Mes de 1 a 12; año de 2 o 4 dígitos; no vencida (válida hasta el fin de ese mes). |
| `Cvv` (VO) | Exactamente 3 dígitos. Se valida y se descarta; nunca se guarda ni se registra. |

Errores de dominio (código → HTTP): `PAYMENT_DECLINED` 402, `PAYMENT_GATEWAY_ERROR` 503, `ORDERS_UNAVAILABLE` 503, `ORDER_NOT_FOUND` 404, `PAYMENT_NOT_FOUND` 404, `ORDER_ALREADY_PAID` 409, `ORDER_NOT_PAYABLE` 409, `VALIDATION_ERROR` 400 (incluye `INVALID_CARD_NUMBER`, `CARD_EXPIRED`, `INVALID_CVV` en `details`).

## Reglas de la pasarela simulada

**Tarjetas de prueba** (se muestran también en la UI y en la documentación):

| Número | Marca | Resultado | `failureCode` |
| --- | --- | --- | --- |
| 4242 4242 4242 4242 | Visa | `APPROVED` | — |
| 5555 5555 5555 4444 | Mastercard | `APPROVED` | — |
| 4000 0000 0000 0002 | Visa | `DECLINED` | `CARD_DECLINED` |
| 4000 0000 0000 9995 | Visa | `DECLINED` | `INSUFFICIENT_FUNDS` |
| 4000 0000 0000 0119 | Visa | `FAILED` | `PROCESSING_ERROR` |
| Cualquier otra Visa/Mastercard válida (Luhn) | — | `APPROVED` | — |

**PSE simulado** (bancos de prueba):

| `bankCode` | Nombre | Resultado | `failureCode` |
| --- | --- | --- | --- |
| `BANCO_APROBADO` | Banco de pruebas — aprobado | `APPROVED` | — |
| `BANCO_RECHAZADO` | Banco de pruebas — rechazado | `DECLINED` | `PSE_REJECTED` |
| `BANCO_ERROR` | Banco de pruebas — con error | `FAILED` | `PROCESSING_ERROR` |

- Sin aleatoriedad: el mismo dato produce siempre el mismo resultado, así las pruebas son estables.
- Latencia simulada configurable con `SIMULATED_LATENCY_MS` (800 por defecto; 0 en pruebas) para que el frontend muestre el estado «procesando».
- El reembolso simulado siempre tiene éxito.

## Criterios de aceptación

- **CA-P01:** Dada una tarjeta aprobada, cuando se paga un pedido propio pendiente, entonces responde `201` con `status: APPROVED`, `reference`, `cardBrand` y `cardLast4`, y el pedido queda `PAID` (verificable con `GET /orders/:id`). La respuesta nunca incluye el número completo ni el CVV.
- **CA-P02:** Dada una tarjeta rechazada, cuando se paga, entonces responde `402 PAYMENT_DECLINED` con `failureCode`; el intento queda guardado como `DECLINED`, el pedido sigue `PENDING_PAYMENT` y se puede reintentar.
- **CA-P03:** Dada la tarjeta de fondos insuficientes, cuando se paga, entonces responde `402 PAYMENT_DECLINED` con `failureCode: INSUFFICIENT_FUNDS`.
- **CA-P04:** Dado un error de la pasarela simulada, cuando se paga, entonces responde `503 PAYMENT_GATEWAY_ERROR`; el intento queda `FAILED` y el pedido no cambia.
- **CA-P05:** Dados datos inválidos (Luhn incorrecto, tarjeta vencida, CVV mal formado, método desconocido, o falta `card` o `pse` según el método), cuando se paga, entonces responde `400` con detalle; no se llama a la pasarela y no se guarda el intento.
- **CA-P06:** Dado un pedido inexistente o de otro usuario, cuando se intenta pagar, entonces responde `404 ORDER_NOT_FOUND`.
- **CA-P07:** Dado un pedido ya pagado, cuando se intenta pagar, entonces responde `409 ORDER_ALREADY_PAID`; dado un pedido `CANCELLED`, `409 ORDER_NOT_PAYABLE`.
- **CA-P08:** Dado un body con `amount` u otro campo no permitido, cuando se paga, entonces responde `400` (campo no permitido). El monto siempre sale de Pedidos.
- **CA-P09:** Dadas dos peticiones concurrentes sobre el mismo pedido, cuando se procesan, entonces solo un pago queda `APPROVED`; el otro termina en `409` o `REFUNDED`. Nunca hay dos pagos aprobados.
- **CA-P10:** Dado que, tras aprobar el pago, `mark-paid` falla por red o timeout (después de 1 reintento), cuando se procesa, entonces se hace el reembolso simulado automático, el pago queda `REFUNDED`, se responde `503 ORDERS_UNAVAILABLE` y el pedido sigue `PENDING_PAYMENT`.
- **CA-P11:** Dado que Pedidos responde que el pedido ya no es pagable (cancelado entre medias), cuando se procesa, entonces se hace el reembolso automático y se responde `409 ORDER_NOT_PAYABLE`.
- **CA-P12:** Dado un pago propio, cuando se llama `GET /payments/:id`, entonces responde `200`; de otro usuario, `404 PAYMENT_NOT_FOUND`. `GET /payments/order/:orderId` devuelve solo los intentos del usuario.
- **CA-P13:** Cuando se llama `GET /payments/methods`, entonces responde `200` con los métodos y los bancos de prueba.
- **CA-P14:** Dada una petición sin token, entonces responde `401`. Dadas más de 10 peticiones `POST /payments` por minuto desde la misma IP, entonces responde `429`.
- **CA-P15:** Dado cualquier flujo de pago, cuando se revisan los logs y las respuestas de error, entonces ninguno contiene el número completo de tarjeta ni el CVV (prueba que captura los logs).

## Contrato HTTP

### Rutas públicas (vía Gateway como `/api/payments/...`, todas con JWT)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/payments` | Procesar el pago de un pedido |
| `GET` | `/payments/methods` | Métodos disponibles y bancos de prueba |
| `GET` | `/payments/order/:orderId` | Intentos de pago del pedido (del usuario) |
| `GET` | `/payments/:id` | Detalle de un pago propio |

En el controlador, `methods` y `order/:orderId` se declaran **antes** que `:id`.

```json
// POST /payments — tarjeta
{ "orderId": "0f8c…", "method": "CARD",
  "card": { "holderName": "ANA GOMEZ", "number": "4242 4242 4242 4242", "expMonth": 12, "expYear": 2030, "cvv": "123" } }

// POST /payments — PSE
{ "orderId": "0f8c…", "method": "PSE", "pse": { "bankCode": "BANCO_APROBADO" } }

// 201 Created
{ "id": "a1b2…", "reference": "PAY-8KQ2M7XD", "orderId": "0f8c…", "amount": 90000,
  "method": "CARD", "status": "APPROVED", "cardBrand": "VISA", "cardLast4": "4242",
  "authorizationCode": "483920", "processedAt": "2026-12-11T15:10:00.000Z",
  "message": "Pago aprobado (simulado)" }

// 402 Payment Required
{ "statusCode": 402, "code": "PAYMENT_DECLINED", "message": "Fondos insuficientes (simulado)",
  "details": { "paymentId": "c3d4…", "failureCode": "INSUFFICIENT_FUNDS" } }
```

### Llamadas salientes a `orders-service` (con `X-Internal-Key`)

- `GET {ORDERS_SERVICE_URL}/internal/orders/:id` → `{ id, userId, total, status }`.
- `POST {ORDERS_SERVICE_URL}/internal/orders/:id/mark-paid` con `{ paymentId, paymentReference }`.

## Modelo de datos (MongoDB, colección `payments`)

- `_id = UUID`; los campos del dominio **sin** número completo, vencimiento, CVV ni titular.
- Índice **único parcial** `{ orderId: 1 }` con `partialFilterExpression: { status: "APPROVED" }`: garantiza un solo pago aprobado por pedido, incluso con peticiones concurrentes.
- Índices `{ orderId: 1 }` y `{ userId: 1, createdAt: -1 }`.

## Seguridad

- `JwtAuthGuard` propio y `@CurrentUser()`.
- Throttler específico para `POST /payments`: 10 peticiones por minuto por IP.
- El filtro de excepciones y el logger enmascaran cualquier dato de tarjeta; el body de `POST /payments` nunca se registra ni se devuelve en errores.
- Helmet, CORS, `ValidationPipe` global estricto.

## Pruebas exigidas

- Dominio: `CardNumber` (Luhn, marcas, casos inválidos), `CardExpiry`, `Cvv` y transiciones de `Payment`.
- Casos de uso con `FakePaymentProcessor`, `FakeOrdersGateway` y repositorio en memoria: aprobado, rechazado, fondos insuficientes, error de pasarela, pedido ajeno, pagado o cancelado, `markPaid` fallando (verificar reembolso) y doble pago.
- E2E (Supertest + `mongodb-memory-server` + Pedidos simulado): CA-P01 a CA-P15.
- Cobertura mínima 80 % en `domain` y `application`.
