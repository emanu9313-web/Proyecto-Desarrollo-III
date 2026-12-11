# Constitución del proyecto Univalle Shop

**Estado:** aprobada por el usuario para la Entrega 1.

Estas reglas condensan las instrucciones de los documentos del curso y de la Guía SDD de la Entrega 1. Si otro requisito las contradice, registrar la discrepancia y resolverla antes de implementar.

## Arquitectura y dependencias

- La solución usa microservicios Node.js/NestJS, React, MongoDB y Docker Compose.
- Cada servicio mantiene su propia base de datos y se comunica con otros servicios solo mediante API REST/JSON. Ningún servicio consulta la base de otro.
- El frontend solo se comunica con el API Gateway.
- Cada servicio aplica arquitectura hexagonal: `infrastructure → application → domain`. El dominio no importa NestJS, Express, Mongoose ni dependencias externas.
- Los casos de uso dependen de puertos; los adaptadores concretos se conectan mediante inyección de dependencias.
- Aplicar SOLID y mantener responsabilidades e interfaces pequeñas.

## Seguridad y calidad

- Solo se aceptan correos `@correounivalle.edu.co`, sin distinguir mayúsculas/minúsculas. Rechazar otro dominio antes de consultar la base de datos.
- Contraseñas almacenadas con bcrypt; secretos fuera del repositorio, mediante variables de entorno y `.env.example` versionado.
- No registrar contraseñas ni tokens. Las credenciales inválidas producen un mensaje genérico.
- Cada criterio de aceptación tendrá pruebas asociadas. Mantener especificación, pruebas e implementación alineadas.
- No implementar requisitos ausentes de la especificación: proponer una enmienda o solicitar aclaración.

## Flujo de trabajo

1. Especificar requisitos y criterios Dado/Cuando/Entonces.
2. Diseñar puertos, adaptadores, contratos y datos.
3. Dividir el trabajo en tareas verificables.
4. Implementar y probar según la especificación aprobada.
5. Verificar y actualizar especificación si cambia el alcance.

Trabajar en cambios pequeños y documentar avances. La guía propone commits convencionales, Jira y entregas semanales mediante PR de GitHub; las operaciones externas se harán cuando estén disponibles y solicitadas.

## Alcance de Entrega 1 según la guía

- Funcional: autenticación, API Gateway que enruta autenticación y frontend.
- UI con datos mock: catálogo, detalle, búsqueda, recomendados, carrito, pedidos y pago.
- Fuera de alcance: backends de catálogo/pedidos/pagos/búsqueda/recomendación, pasarela real, Kubernetes y recuperación de contraseña.
- Contenedores: `users-db`, `users-service`, `catalog-service`, `orders-service`, `api-gateway` y `frontend`.

## Discrepancia pendiente

La primera página de la guía enumera “registro de usuarios desde la UI (solo funcional)” dentro de lo que se debe construir; la sección de alcance detallado, el prompt maestro y la hoja de ruta ubican el registro de usuarios en la Entrega 2. Para evitar ampliar el alcance contradictoriamente, el usuario aprobó excluir el registro de Entrega 1 y limitarse al login descrito en la sección 6.

---

## Enmienda — Entrega 2

**Estado:** propuesta, pendiente de aprobación del equipo.

Esta enmienda **agrega** reglas para la Entrega 2 (Guía SDD — Entrega 2: Catálogo + Pedidos + Pagos). No elimina ni cambia las reglas anteriores.

### Regla de dependencia de Clean Architecture

Cada servicio se organiza en cuatro anillos. Las dependencias solo apuntan hacia adentro:

| Anillo (Clean) | Carpeta | Contiene | Puede importar |
| --- | --- | --- | --- |
| Entities | `src/domain/` | Entidades, value objects y errores de dominio | Nada externo |
| Use Cases | `src/application/` | Casos de uso, puertos (interfaces) y DTOs de aplicación | `domain` |
| Interface Adapters | `src/infrastructure/` (`http`, `persistence`, `clients`, `security`, `storage`, `processor`, `system`, `seed`) | Controladores, repositorios Mongo, clientes HTTP, pasarela simulada y mappers | `application`, `domain` |
| Frameworks & Drivers | `main.ts`, `*.module.ts` y esquemas Mongoose | Arranque e inyección de dependencias | Todo |

- Los controladores solo traducen HTTP ↔ casos de uso.
- Los esquemas Mongoose nunca salen de `infrastructure`.
- Entre capas se usan **mappers** (documento ↔ entidad, entidad ↔ DTO de respuesta).
- Los casos de uso reciben los puertos por tokens de inyección (`Symbol`), nunca clases concretas.
- Mongoose, el cliente HTTP, multer y JWT viven solo en `infrastructure`.

### Comunicación entre servicios

- Navegador → Gateway → servicio, en las rutas públicas del negocio y con JWT.
- Servicio → servicio solo por endpoints `/internal/*`, protegidos con la cabecera `X-Internal-Key` (`INTERNAL_API_KEY`) y **nunca enrutados por el Gateway**.
- Sin ciclos: `payments → orders → catalog`. `users-service` es independiente.
- Cada llamada interna vive detrás de un puerto (`CatalogGateway`, `OrdersGateway`): los casos de uso no saben que existe HTTP.
- Cada servicio nuevo tiene su propia base (`catalog-db`, `orders-db`, `payments-db`) y no se publica al host (solo `expose`).

### Seguridad adicional

- El precio y el monto de un pago **nunca** se toman del cliente; el `userId` siempre sale del `sub` del JWT.
- La pasarela de pagos es **simulada**: nunca se guarda ni se registra en logs el número completo de tarjeta, el CVV ni el vencimiento. Solo marca y últimos 4 dígitos.
- Los roles se verifican en el backend. `STAFF` administra el catálogo.
- `JWT_SECRET` es idéntico en todos los servicios que verifican tokens; `INTERNAL_API_KEY` es idéntica en catálogo, pedidos y pagos.

### Regla de no regresión

- Los cambios son **aditivos**. No se modifica la lógica de `users-service` ni los valores de los tokens de color del design system ni los módulos `search` y `recommendations` del frontend.
- Al final de cada fase se ejecuta el regression gate de la guía (sección 3.2).
- Cuando la guía y el repositorio difieran: **nombres y convenciones de código** → gana el repositorio; **comportamiento y contratos de API** → gana la guía. Cada diferencia se anota en `docs/baseline.md`.

### Comentarios guía y documentación

- Todo archivo de código nuevo lleva un encabezado en español con `PROPÓSITO:`, `CAPA:`, `SE CONECTA CON:` y `LIBRERÍAS:`, y un comentario `CONEXIÓN:` en cada punto de comunicación entre servicios.
- La documentación obligatoria es `docs/EJECUCION_Y_ARQUITECTURA.md`.

### Alcance de la Entrega 2

- **Se construye:** `catalog-service`, `orders-service`, `payments-service` (pasarela simulada), API Gateway v2 y Frontend v2 (catálogo, carrito, pedidos y pagos reales; panel de administración para `STAFF`).
- **Sigue con mock:** búsqueda y recomendación.
- **Fuera de alcance:** pasarela real, servicios de búsqueda y recomendación, recuperación de contraseña, Kubernetes, colas de mensajes y cambios de lógica en `users-service`.
- **Registro de usuarios:** la guía de la Entrega 2 lo deja fuera («si el repositorio ya incluye registro, se deja tal cual»). Como el repositorio no lo incluye, **no se construye en esta entrega**. Esto cierra la discrepancia anterior para la Entrega 2.
