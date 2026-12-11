# Tareas: servicio de catálogo

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo. Épica de Jira: *Catalog Service*.

Cada tarea es un cambio pequeño y verificable, con su commit convencional (`feat(catalog): …`). Las claves de Jira (`UVS-xx`) se agregan cuando el equipo las defina.

## Fase 2 — Dominio y aplicación (sin base de datos ni red)

1. Configurar el paquete: dependencias, `jest.config.js`, `tsconfig.test.json` y scripts `test`/`build`, siguiendo `users-service`.
2. Value objects `Money`, `Sku` y `Stock` con sus pruebas (casos válidos e inválidos).
3. Entidades `Product`, `Category` e `InventoryReservation`, y errores de dominio con su `code`.
4. Puertos en `application/ports/catalog.ports.ts` con sus tokens `Symbol`.
5. Repositorios en memoria para pruebas (`InMemoryProductRepository`, etc.).
6. Casos de uso de productos: `ListProducts`, `GetProduct`, `CreateProduct`, `UpdateProduct`, `DeactivateProduct` con pruebas (CA-C01 a C05 y C08 a nivel de caso de uso).
7. Casos de uso de categorías: `ListCategories`, `CreateCategory`, `UpdateCategory` con pruebas.
8. `AdjustInventory` con prueba de stock negativo (CA-C07).
9. `ReserveInventory` y `ReleaseInventory` con pruebas de todo-o-nada, compensación e idempotencia (CA-C10 a C12).
10. `GetProductsByIds` y `UploadProductImage` (con un `ImageStorage` falso) con pruebas.
11. Cobertura de `domain` y `application` ≥ 80 %. Regression gate.

## Fase 3 — Infraestructura

12. Esquemas Mongoose, mappers y repositorios Mongo, incluido `adjustStock` atómico.
13. `configure-app.ts`, `domain-exception.filter.ts` y validación de variables de entorno al arrancar.
14. Guards: `JwtAuthGuard`, `RolesGuard` con `@Roles('STAFF')` e `InternalKeyGuard`.
15. Controladores públicos de productos y categorías con sus DTOs.
16. Controlador interno (`/internal/products`, `/internal/inventory/reserve`, `/internal/inventory/release`).
17. Subida de imágenes: `DiskImageStorage`, verificación de firma y servicio estático de `/catalog/uploads`.
18. Seed de categorías y productos con SVG de `seed-assets/`.
19. Pruebas E2E CA-C01 a CA-C14 con `mongodb-memory-server`, incluida la de concurrencia.
20. `.env.example`, `README.md` del servicio y comentarios guía (`PROPÓSITO`, `CAPA`, `SE CONECTA CON`, `LIBRERÍAS`).
21. Regression gate.
