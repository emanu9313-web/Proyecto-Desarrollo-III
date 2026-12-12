# Changelog

## 0.2.0 — Entrega 2: catálogo, pedidos y pagos simulados

### Agregado
- **catalog-service** (3002, `catalog-db`): productos, categorías, inventario con reservas idempotentes, imágenes (STAFF) y seed de desarrollo.
- **orders-service** (3003, `orders-db`): carrito por usuario, checkout como saga con compensación (reserva/liberación de stock), historial paginado y cancelación.
- **payments-service** (3004, `payments-db`): pasarela **simulada** con tarjetas y bancos de prueba, anti doble cobro (índice único parcial), reembolso automático si Pedidos no responde y logs sin datos de tarjeta.
- **api-gateway v2**: proxy único para auth, catálogo, pedidos y pagos; `/api/internal/*` bloqueado (404); subida multipart.
- **Frontend**: catálogo real con búsqueda, filtros y paginación; detalle con galería; carrito real; checkout; pedidos con pagar/cancelar; pantalla de pago simulado; panel STAFF `/admin/catalogo`; 29 pruebas Vitest.
- **Docker Compose**: 10 contenedores (una BD por servicio; los servicios nuevos no publican puertos).
- **Documentación y scripts**: `docs/EJECUCION_Y_ARQUITECTURA.md`, `scripts/smoke-test.sh` (14 pasos), `check-docs-coverage.sh`, `check-guide-comments.sh` y `verify-comments-only.mjs`.
- Comentarios guía en español en todo el código nuevo y, en la rama `feature/comentarios-guia`, en el código de la Entrega 1 (solo comentarios, verificado).

### Verificación
- Pruebas: catalog 96, orders 82, payments 84, gateway 25, frontend 29 en verde; users 20/21 (CA-05 es una falla conocida de la prueba de la Entrega 1, ver `docs/baseline.md`).
- `scripts/smoke-test.sh`: 14/14 contra los servicios en local.

### Pendiente / limitaciones
- `docker compose up --build` no se pudo ejecutar en el equipo de desarrollo (sin Docker); validar en un equipo con Docker.
- El proyecto no tiene ESLint ni Prettier configurados.
- Búsqueda avanzada y recomendaciones siguen en mock.

## 0.1.0 (en desarrollo)

- Se añadieron las especificaciones SDD y se aprobaron antes de comenzar la implementación.
- Se implementaron la base del auth-service, el Gateway, el frontend con mocks y la configuración de Docker Compose.
- `npm run build` compiló correctamente los tres workspaces.
- Las pruebas unitarias de autenticación (13) y del Gateway (5) pasaron.
- La prueba E2E de autenticación usa MongoDB en memoria; su binario no terminó de descargarse en este entorno.
- No se pudo validar la imagen ni levantar Compose porque Docker no está instalado en este entorno.
