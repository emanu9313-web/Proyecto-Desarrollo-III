/**
 * PROPÓSITO: Errores de negocio del catálogo. Cada uno lleva un código estable (SNAKE_CASE)
 *   que el frontend y los otros servicios pueden interpretar.
 * CAPA: domain (Entities) — no depende de NestJS ni de HTTP.
 * SE CONECTA CON:
 *  - Los value objects, entidades y casos de uso los lanzan.
 *  - El filtro de excepciones de infraestructura (Fase 3) traduce cada código a su estado HTTP.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */

/** Base de todos los errores del catálogo: mensaje en español, código y detalle opcional. */
export abstract class CatalogError extends Error {
  abstract readonly code: string;

  constructor(message: string, readonly details?: unknown) {
    super(message);
    this.name = new.target.name;
  }
}

/** Datos con formato inválido (precio, nombre, SKU, cantidades…) → HTTP 400. */
export class ValidationError extends CatalogError {
  readonly code = 'VALIDATION_ERROR';
}

/** El producto no existe, o está inactivo para quien no es STAFF → HTTP 404 (CA-C02). */
export class ProductNotFoundError extends CatalogError {
  readonly code = 'PRODUCT_NOT_FOUND';
  constructor() {
    super('El producto no existe');
  }
}

/** La categoría indicada no existe → HTTP 404 (CA-C05). */
export class CategoryNotFoundError extends CatalogError {
  readonly code = 'CATEGORY_NOT_FOUND';
  constructor() {
    super('La categoría no existe');
  }
}

/** Ya hay un producto con ese SKU → HTTP 409 (CA-C04). */
export class DuplicateSkuError extends CatalogError {
  readonly code = 'DUPLICATE_SKU';
  constructor() {
    super('Ya existe un producto con ese SKU');
  }
}

/** Ya hay una categoría con ese nombre → HTTP 409. */
export class DuplicateCategoryError extends CatalogError {
  readonly code = 'DUPLICATE_CATEGORY';
  constructor() {
    super('Ya existe una categoría con ese nombre');
  }
}

/** No hay unidades suficientes; `details` lista los productId afectados → HTTP 409 (CA-C07, CA-C10). */
export class InsufficientStockError extends CatalogError {
  readonly code = 'INSUFFICIENT_STOCK';
  constructor(productIds: string[] = []) {
    super('No hay inventario suficiente', { productIds });
  }
}

/** El producto está desactivado o no existe al reservar → HTTP 409 (CA-C08). */
export class ProductUnavailableError extends CatalogError {
  readonly code = 'PRODUCT_UNAVAILABLE';
  constructor(productIds: string[] = []) {
    super('El producto no está disponible', { productIds });
  }
}

/** Un producto ya tiene el máximo de 6 imágenes → HTTP 409. */
export class TooManyImagesError extends CatalogError {
  readonly code = 'TOO_MANY_IMAGES';
  constructor(max: number) {
    super(`Un producto admite máximo ${max} imágenes`);
  }
}

/** El archivo no es PNG, JPEG ni WebP según su firma real → HTTP 415 (CA-C09). */
export class UnsupportedImageTypeError extends CatalogError {
  readonly code = 'UNSUPPORTED_IMAGE_TYPE';
  constructor() {
    super('Solo se aceptan imágenes PNG, JPG o WebP');
  }
}

/** La imagen supera el tamaño máximo → HTTP 413 (CA-C09). */
export class ImageTooLargeError extends CatalogError {
  readonly code = 'IMAGE_TOO_LARGE';
  constructor(maxMb: number) {
    super(`La imagen supera el tamaño máximo de ${maxMb} MB`);
  }
}

/** Se intentó reservar otra vez con un reservationId que ya fue liberado → HTTP 409. */
export class ReservationReleasedError extends CatalogError {
  readonly code = 'RESERVATION_RELEASED';
  constructor() {
    super('La reserva ya fue liberada y no se puede volver a usar');
  }
}
