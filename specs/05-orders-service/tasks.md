# Tareas: servicio de pedidos

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo. Épica de Jira: *Orders Service*.

Commits convencionales `feat(orders): …`; claves `UVS-xx` cuando el equipo las defina.

## Fase 4 — Dominio y aplicación (sin base de datos ni red)

1. Configurar el paquete: dependencias, `jest.config.js`, `tsconfig.test.json` y scripts, siguiendo `users-service`.
2. Value objects `Money`, `OrderStatus` y `OrderNumber` con pruebas.
3. Entidades `Cart` y `CartItem` con pruebas de límites (20 líneas, cantidad 1 a 10), suma de cantidades y total.
4. Entidad `Order` con pruebas de transiciones y de idempotencia de `markPaid`.
5. Puertos en `application/ports/orders.ports.ts` con tokens `Symbol`; `FakeCatalogGateway` y repositorios en memoria.
6. Casos de uso del carrito: `GetCart`, `AddItemToCart`, `UpdateCartItem`, `RemoveCartItem`, `ClearCart` (CA-O01 a O05).
7. `Checkout` con pruebas de éxito, carrito vacío, stock insuficiente, catálogo caído y compensación al fallar el guardado (CA-O07 a O11).
8. `ListOrders`, `GetOrder` y `CancelOrder` con pruebas de propiedad, idempotencia y fallo de liberación (CA-O12 a O14).
9. `GetOrderForPayment` y `MarkOrderPaid` con pruebas de idempotencia y errores (CA-O16 a O18).
10. Cobertura de `domain` y `application` ≥ 80 %. Regression gate.

## Fase 5 — Infraestructura

11. Esquemas Mongoose, mappers y repositorios Mongo (`carts` con `_id = userId`; `orders` con índices).
12. `configure-app.ts`, `domain-exception.filter.ts` y validación de variables de entorno.
13. `JwtAuthGuard`, `@CurrentUser()` e `InternalKeyGuard`.
14. Controladores del carrito y de pedidos (rutas fijas antes de `:id`).
15. Controlador interno (`GET /internal/orders/:id`, `POST /internal/orders/:id/mark-paid`).
16. `HttpCatalogGateway` con timeout, un reintento y traducción de errores, con su comentario `CONEXIÓN:`.
17. Pruebas E2E CA-O01 a CA-O18 con catálogo simulado.
18. `.env.example`, `README.md` del servicio y comentarios guía.
19. Regression gate.
