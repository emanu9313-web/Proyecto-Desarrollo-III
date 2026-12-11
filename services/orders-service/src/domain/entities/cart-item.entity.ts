/**
 * PROPÓSITO: Línea del carrito: una "foto" del producto (SKU, nombre, precio e imagen) tomada al momento
 *   de agregarlo, más la cantidad (1 a 10). En el checkout el precio se vuelve a consultar en Catálogo:
 *   esta foto solo sirve para mostrar el carrito.
 * CAPA: domain (Entities).
 * SE CONECTA CON: Cart (la contiene) y los casos de uso del carrito.
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/orders.errors';
import { Money } from '../value-objects/money.vo';

export const MAX_QUANTITY_PER_LINE = 10;

/** Datos del producto que llegan de Catálogo al agregarlo. */
export interface ProductSnapshot {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  imageUrl: string | null;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  unitPrice: Money;
  quantity: number;
  imageUrl: string | null;
}

/** Revisa que la cantidad sea un entero entre 1 y 10 (CA-O05). */
export function assertValidQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_LINE) {
    throw new ValidationError(`La cantidad debe ser un número entero entre 1 y ${MAX_QUANTITY_PER_LINE}`);
  }
}
