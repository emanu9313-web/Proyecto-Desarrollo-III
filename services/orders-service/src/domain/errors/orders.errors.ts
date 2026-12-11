/**
 * PROPÓSITO: Errores de negocio de pedidos, cada uno con un código estable (SNAKE_CASE) que el frontend
 *   y payments-service pueden interpretar.
 * CAPA: domain (Entities) — no depende de NestJS ni de HTTP.
 * SE CONECTA CON: entidades, casos de uso y el adaptador HttpCatalogGateway (Fase 5), que traduce los
 *   errores de Catálogo a estos. El filtro de infraestructura los convierte en respuestas HTTP.
 * LIBRERÍAS: ninguna.
 */

export abstract class OrdersError extends Error {
  abstract readonly code: string;

  constructor(message: string, readonly details?: unknown) {
    super(message);
    this.name = new.target.name;
  }
}

/** Datos inválidos (cantidad, notas, método de entrega…) → 400 (CA-O05). */
export class ValidationError extends OrdersError {
  readonly code = 'VALIDATION_ERROR';
}

/** El carrito está vacío al hacer checkout → 409 (CA-O07). */
export class EmptyCartError extends OrdersError {
  readonly code = 'EMPTY_CART';
  constructor() {
    super('Tu carrito está vacío');
  }
}

/** El carrito ya tiene el máximo de 20 productos distintos → 409. */
export class CartLimitExceededError extends OrdersError {
  readonly code = 'CART_LIMIT_EXCEEDED';
  constructor(max: number) {
    super(`El carrito admite máximo ${max} productos distintos`);
  }
}

/** El producto que se quiere modificar no está en el carrito → 404. */
export class CartItemNotFoundError extends OrdersError {
  readonly code = 'CART_ITEM_NOT_FOUND';
  constructor() {
    super('Ese producto no está en tu carrito');
  }
}

/** El producto no existe en Catálogo → 404 (CA-O03). */
export class ProductNotFoundError extends OrdersError {
  readonly code = 'PRODUCT_NOT_FOUND';
  constructor() {
    super('El producto no existe');
  }
}

/** El producto está desactivado en Catálogo → 409 (CA-O03). */
export class ProductUnavailableError extends OrdersError {
  readonly code = 'PRODUCT_UNAVAILABLE';
  constructor(productIds: string[] = []) {
    super('Uno o más productos ya no están disponibles', { productIds });
  }
}

/** No hay unidades suficientes → 409 (CA-O04, CA-O09). */
export class InsufficientStockError extends OrdersError {
  readonly code = 'INSUFFICIENT_STOCK';
  constructor(productIds: string[] = []) {
    super('No hay inventario suficiente', { productIds });
  }
}

/** El pedido no existe o no pertenece al usuario → 404 (CA-O12). */
export class OrderNotFoundError extends OrdersError {
  readonly code = 'ORDER_NOT_FOUND';
  constructor() {
    super('El pedido no existe');
  }
}

/** Transición de estado no permitida, por ejemplo cancelar un pedido pagado → 409 (CA-O13). */
export class InvalidOrderStateError extends OrdersError {
  readonly code = 'INVALID_ORDER_STATE';
  constructor(message = 'El pedido no permite esta acción en su estado actual') {
    super(message);
  }
}

/** Se intentó pagar un pedido cancelado → 409 (CA-O18). */
export class OrderNotPayableError extends OrdersError {
  readonly code = 'ORDER_NOT_PAYABLE';
  constructor() {
    super('El pedido ya no se puede pagar');
  }
}

/** El pedido ya fue pagado con otro pago → 409 (CA-O18). */
export class OrderAlreadyPaidError extends OrdersError {
  readonly code = 'ORDER_ALREADY_PAID';
  constructor() {
    super('El pedido ya fue pagado');
  }
}

/** Catálogo no respondió a tiempo o falló → 503 (CA-O10, CA-O14). */
export class CatalogUnavailableError extends OrdersError {
  readonly code = 'CATALOG_UNAVAILABLE';
  constructor() {
    super('El catálogo no está disponible en este momento. Intenta de nuevo');
  }
}
