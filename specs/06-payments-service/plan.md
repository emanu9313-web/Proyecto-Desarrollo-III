# Plan técnico: servicio de pagos (pasarela simulada)

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo.

## Estructura (Clean Architecture + hexagonal)

Servicio nuevo. Se registra como workspace del monorepo (`services/payments-service`, paquete `@univalle/payments-service`).

```
services/payments-service/
├── Dockerfile · .env.example · package.json · README.md · jest.config.js · nest-cli.json · tsconfig*.json
├── test/payments.e2e-spec.ts            # CA-P01 a CA-P15, con Pedidos simulado
└── src/
    ├── domain/
    │   ├── entities/         payment.entity.ts
    │   ├── value-objects/    money.vo.ts · card-number.vo.ts · card-expiry.vo.ts · cvv.vo.ts · payment-status.vo.ts
    │   └── errors/           payments.errors.ts
    ├── application/
    │   ├── ports/            payments.ports.ts    # PaymentRepository, PaymentProcessor, OrdersGateway, IdGenerator, Clock + tokens
    │   ├── use-cases/        process-payment · get-payment · list-payments-by-order · get-payment-methods
    │   └── dto/
    ├── infrastructure/
    │   ├── http/             payments.controller.ts · dto/ · domain-exception.filter.ts
    │   ├── persistence/      schemas/ · mongo-payment.repository.ts · mappers/
    │   ├── processor/        simulated-payment.processor.ts
    │   ├── clients/          http-orders.gateway.ts
    │   ├── security/         jwt-auth.guard.ts · current-user.decorator.ts
    │   └── system/           uuid-id-generator.ts · system-clock.ts · safe-logger.ts (enmascara datos de tarjeta)
    ├── configure-app.ts
    ├── payments.module.ts
    └── main.ts
```

## Puertos

```ts
interface PaymentRepository { save(payment); findById(id); findByOrder(orderId); }
interface PaymentProcessor {            // la "pasarela": hoy simulada, mañana real
  charge(req: ChargeRequest): Promise<ChargeResult>;   // { outcome: 'APPROVED'|'DECLINED'|'FAILED', failureCode?, authorizationCode? }
  refund(authorizationCode: string): Promise<void>;
}
interface OrdersGateway {
  getOrder(orderId: string): Promise<{ id: string; userId: string; total: number; status: string }>;
  markPaid(orderId: string, paymentId: string, paymentReference: string): Promise<void>;
}
interface IdGenerator { next(): string; reference(): string }
interface Clock { now(): Date }
```

`ChargeRequest` solo lleva lo necesario para decidir el resultado: método, monto, marca, últimos 4 dígitos y, **solo en memoria durante la llamada**, el número normalizado para que la simulación lo compare con las tarjetas de prueba. Nunca se persiste.

## Casos de uso

`ProcessPayment`, `GetPayment`, `ListPaymentsByOrder` y `GetPaymentMethods`.

## Flujo de `ProcessPayment` (saga con compensación)

1. Validar con los value objects (`CardNumber`, `CardExpiry`, `Cvv`, `Money`). Si fallan → `400`, sin tocar red ni base de datos.
2. `ordersGateway.getOrder(orderId)`. Si no existe o su `userId` ≠ `sub` del token → `OrderNotFoundError` (404). Si está `PAID` → `OrderAlreadyPaidError`; si está `CANCELLED` → `OrderNotPayableError` (409).
3. Crear el `Payment` con `amount = order.total` (nunca del cliente).
4. `paymentProcessor.charge(...)`:
   - `DECLINED` → guardar el intento `DECLINED` y lanzar `PaymentDeclinedError` (402).
   - `FAILED` → guardar `FAILED` y lanzar `PaymentGatewayError` (503).
5. `APPROVED` → guardar **primero** el pago `APPROVED`. El índice único parcial impide un segundo aprobado; si choca → reembolsar y `409 ORDER_ALREADY_PAID` (CA-P09).
6. `ordersGateway.markPaid(...)` con un reintento solo ante red o timeout (es idempotente por `paymentId`):
   - Éxito → devolver el pago.
   - Fallo de red → `paymentProcessor.refund(...)`, pago `REFUNDED`, `OrdersUnavailableError` (503) (CA-P10).
   - Pedidos responde `409` (cancelado o pagado con otro pago) → reembolso, pago `REFUNDED` y el error de dominio correspondiente (CA-P11).

## Adaptadores

- `SimulatedPaymentProcessor`: aplica las tablas de tarjetas y bancos de prueba, espera `SIMULATED_LATENCY_MS` y genera un `authorizationCode` de 6 dígitos.
- `HttpOrdersGateway`: `fetch` nativo con timeout `ORDERS_TIMEOUT_MS` (3000) y `X-Internal-Key`; un reintento ante red o timeout; traduce `404` → `OrderNotFoundError` y `409` → `OrderNotPayableError` u `OrderAlreadyPaidError`.

## Protección de datos de tarjeta

- El DTO de `POST /payments` se valida con `class-validator`, pero el controlador no lo registra.
- `domain-exception.filter.ts` nunca devuelve el body recibido.
- `safe-logger.ts` reemplaza cualquier secuencia de 13 a 19 dígitos y cualquier campo `cvv` antes de escribir un log.
- CA-P15 se prueba capturando la salida del logger durante los E2E.

## Configuración

Variables: `PORT=3004`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `INTERNAL_API_KEY` (igual a la de catálogo y pedidos), `ORDERS_SERVICE_URL`, `ORDERS_TIMEOUT_MS`, `SIMULATED_LATENCY_MS`, `FRONTEND_ORIGIN`. Se validan al arrancar.

## Integración con el monorepo

Agregar el workspace cambia el `package-lock.json`. Los Dockerfiles existentes copian el `package.json` de cada workspace antes de `npm ci`; en la Fase 9 se verifica si necesitan una línea `COPY` adicional (riesgo R5 de `docs/baseline.md`).

## Verificación

1. Fase 6: dominio y casos de uso con fakes, sin base de datos ni red.
2. Fase 7: infraestructura y E2E CA-P01 a CA-P15.
3. Regression gate al cierre de cada fase.

Este documento no autoriza implementar hasta que la especificación quede aprobada.
