# Tareas: servicio de pagos (pasarela simulada)

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo. Épica de Jira: *Payments Service*.

Commits convencionales `feat(payments): …`; claves `UVS-xx` cuando el equipo las defina.

## Fase 6 — Dominio y aplicación (sin base de datos ni red)

1. Crear el workspace `services/payments-service` (paquete `@univalle/payments-service`) con `main.ts`, módulo y `GET /health`, siguiendo la estructura de los demás servicios.
2. Value objects `Money`, `CardNumber` (Luhn y marcas), `CardExpiry`, `Cvv` y `PaymentStatus` con pruebas de casos válidos e inválidos.
3. Entidad `Payment` con pruebas de la única transición permitida (`APPROVED → REFUNDED`).
4. Puertos en `application/ports/payments.ports.ts` con tokens `Symbol`; `FakePaymentProcessor`, `FakeOrdersGateway` y repositorio en memoria.
5. `ProcessPayment` con pruebas: aprobado, rechazado, fondos insuficientes, error de pasarela, pedido ajeno, pagado y cancelado, `markPaid` fallando con reembolso, pedido cancelado entre medias y doble pago.
6. `GetPayment`, `ListPaymentsByOrder` y `GetPaymentMethods` con pruebas.
7. Cobertura de `domain` y `application` ≥ 80 %. Regression gate.

## Fase 7 — Infraestructura

8. Esquema Mongoose con índice único parcial, mapper y `MongoPaymentRepository`.
9. `SimulatedPaymentProcessor` con las tablas de tarjetas y bancos de prueba y la latencia configurable.
10. `HttpOrdersGateway` con timeout, un reintento y traducción de errores, con su comentario `CONEXIÓN:`.
11. `configure-app.ts`, `domain-exception.filter.ts`, `safe-logger.ts` y validación de variables de entorno.
12. `JwtAuthGuard`, `@CurrentUser()` y throttler de `POST /payments` (10 por minuto por IP).
13. `PaymentsController` (rutas fijas antes de `:id`).
14. Pruebas E2E CA-P01 a CA-P15, incluida la captura de logs de CA-P15 y la concurrencia de CA-P09.
15. `.env.example`, `README.md` del servicio y comentarios guía.
16. Regression gate.
