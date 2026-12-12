# Especificación v2 (enmienda): frontend de Univalle Shop

**Estado:** propuesta para la Entrega 2, pendiente de aprobación del equipo. Complementa a `spec.md` (Entrega 1), que sigue vigente.

## Principios

- No se cambian los tokens de color, la tipografía ni las clases base del design system (`button button-red`, `button-dark`, `button-outline`, `input-wrap`, `shop-card`). El repositorio no tiene componentes `Button`, `Input` ni `Card` (ver `docs/baseline.md`, D4): los componentes nuevos reutilizan esas clases.
- Paleta: solo blanco, negro, rojo y grises neutros. **Prohibido agregar colores nuevos.**
- Los módulos `catalog`, `cart`, `orders` y `payments` ya tienen puertos y adaptadores mock. Se agregan **adaptadores HTTP** y se cambia la composición de dependencias para usarlos. **Los mocks no se borran.**
- Los módulos `search` y `recommendations` siguen en mock, sin cambios.
- Se conservan los nombres de módulo del repositorio: `cart` y `orders` por separado (la guía propone `cart-orders`; ver D5).

## Requisitos y aceptación

- **FE-09 (cliente HTTP):** `shared/api-client.ts` sigue siendo el cliente único: usa `VITE_API_URL`, agrega `Authorization: Bearer <token>` y traduce `{ code, message }` a un tipo `ApiError`. Ante `401`, limpia la sesión y redirige a `/login` (hoy no lo hace; ver D7).
- **FE-10 (mensajes):** los errores se muestran en español y legibles para el usuario, sin códigos técnicos. Un `503` muestra «Servicio no disponible, intenta de nuevo» sin romper el resto de la app.
- **FE-11 (catálogo `/`):** grilla real con filtro por categoría, orden, búsqueda de texto del catálogo y paginación; estados cargando, vacío y error.
- **FE-12 (detalle `/producto/:id`):** galería de imágenes, descripción, precio en COP, stock, selector de cantidad y botón rojo «Agregar al carrito».
- **FE-13 (carrito `/carrito`):** ítems con imagen, stepper de cantidad, quitar ítem, vaciar (con confirmación), total y botón rojo «Confirmar pedido». El contador del carrito en la navbar sale del carrito real (círculo rojo, texto blanco).
- **FE-14 (historial `/pedidos`):** lista paginada con número de pedido, fecha, total y estado.
- **FE-15 (detalle `/pedidos/:id`, nueva):** detalle y estado. Si está `PENDING_PAYMENT`: botón rojo «Pagar ahora» y botón secundario «Cancelar pedido» (con confirmación). Si está `PAID`: referencia del pago.
- **FE-16 (pago `/pago/:orderId`):** pantalla de pasarela simulada (ver abajo). `/pago` sin id redirige a `/pedidos` (ver D12).
- **FE-17 (admin `/admin/catalogo`, nueva):** solo `STAFF`. Tabla de productos, crear y editar, ajuste de inventario, subida de imágenes, activar y desactivar (con confirmación) y gestión de categorías. El backend igualmente impone el rol.
- **FE-18:** todas las rutas excepto `/login` siguen protegidas por `ProtectedRoute`; `/admin/catalogo` además exige rol `STAFF`.

## Pantalla de pago (pasarela simulada)

- Aviso fijo arriba, fondo negro y texto blanco: **«PASARELA SIMULADA — Proyecto académico. No ingreses datos reales.»**
- Resumen del pedido (número, ítems y total en COP) leído de Pedidos. Si el pedido no está `PENDING_PAYMENT`, redirige a su detalle.
- Selector de método con botones secundarios: Tarjeta o PSE.
- Tarjeta: titular; número en grupos de 4, con marca detectada por prefijo y validación de Luhn en el cliente; vencimiento `MM/AA`; CVV (`type="password"`, `inputMode="numeric"`, máximo 3). `autoComplete="off"`.
- PSE: lista de bancos de prueba de `GET /payments/methods`.
- Panel desplegable con las tarjetas de prueba y un botón «Copiar» por número.
- **Datos sensibles:** nunca van a `localStorage`, `sessionStorage` ni a la consola; se limpian del estado al terminar o al salir de la pantalla.
- Botón rojo «Pagar $X» con spinner, deshabilitado mientras hay una petición (evita doble clic).
- Resultados: aprobado (referencia, monto y botones «Ver mi pedido» y «Seguir comprando»); rechazado (mensaje según `failureCode` y botón «Intentar de nuevo»); error de pasarela o servicio no disponible (aviso claro, el pedido sigue pendiente).

## Estilo y accesibilidad

- Botones primarios rojos con hover (`--red-hover`, `translateY(-2px)`, sombra, 200 ms); secundarios con borde negro que se invierten en hover.
- Insignias de estado sin colores nuevos: `PENDING_PAYMENT` = borde negro sobre blanco; `PAID` = fondo negro, texto blanco; `CANCELLED` = borde rojo, texto rojo.
- Precios con `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })`.
- Confirmación (modal propio) antes de cancelar un pedido, vaciar el carrito o desactivar un producto.
- Móvil primero; etiquetas en todos los campos, foco visible, contraste AA y `alt` en imágenes.

## Adaptación de puertos

El tipo `Product` del mock (`category` como texto, `emoji`, `tone`, `rating`) no coincide con el contrato real (`sku`, `imageUrls`, `stock`, `category` como objeto). El puerto `CatalogRepository` se amplía con los campos reales y el adaptador HTTP mapea la respuesta; el mock se ajusta para seguir cumpliendo el puerto (ver D6).

## Estructura sugerida

```
frontend/src/modules/
├── catalog/       ports/ · adapters/{mock-catalog, http-catalog}.repository.ts · pages/ · components/
├── cart/          ports/ · adapters/{memory-cart, http-cart}.repository.ts
├── orders/        ports/ · adapters/{mock-orders, http-orders}.repository.ts · pages/
├── payments/      ports/ · adapters/{mock-payment, http-payment}.repository.ts · utils/{luhn, card-format}.ts · pages/ · components/
└── admin-catalog/ pages/ · components/          # NUEVO, solo STAFF
```

## Pruebas

Vitest + React Testing Library (se agregan como dependencias de desarrollo): `ProductCard`, `CartPage` (totales y stepper), `ProtectedRoute` por rol `STAFF`, `luhn.ts`, `CardForm` (validaciones y que no persista datos), `PaymentPage` (aprobado y rechazado con adaptador simulado) y los adaptadores HTTP con `fetch` simulado. **El login existente no cambia.**
