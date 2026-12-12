/**
 * PROPÓSITO: Entidad Carrito. Hay uno por usuario (identificado por el sub del JWT). Reglas:
 *   máximo 20 productos distintos, cantidad por línea de 1 a 10, y agregar un producto que ya está
 *   suma las cantidades con tope 10 (CA-O02).
 * CAPA: domain (Entities).
 * SE CONECTA CON: los casos de uso del carrito y Checkout; el repositorio Mongo lo guarda con
 *   toSnapshot() y lo reconstruye con restore() (Fase 5).
 * LIBRERÍAS: ninguna.
 */
import { CartLimitExceededError, CartItemNotFoundError } from '../errors/orders.errors';
import { Money } from '../value-objects/money.vo';
import { CartItem, MAX_QUANTITY_PER_LINE, ProductSnapshot, assertValidQuantity } from './cart-item.entity';

export const MAX_CART_LINES = 20;

export interface CartSnapshot {
  userId: string;
  items: Array<Omit<CartItem, 'unitPrice'> & { unitPrice: number }>;
  updatedAt: Date;
}

export class Cart {
  private constructor(
    readonly userId: string,
    private _items: CartItem[],
    private _updatedAt: Date,
  ) {}

  static empty(userId: string, now: Date): Cart {
    return new Cart(userId, [], now);
  }

  static restore(s: CartSnapshot): Cart {
    return new Cart(s.userId, s.items.map((i) => ({ ...i, unitPrice: Money.of(i.unitPrice) })), s.updatedAt);
  }

  get items(): CartItem[] {
    return this._items.map((i) => ({ ...i }));
  }

  get updatedAt(): Date {
    return this._updatedAt;
  }

  get isEmpty(): boolean {
    return this._items.length === 0;
  }

  quantityOf(productId: string): number {
    return this._items.find((i) => i.productId === productId)?.quantity ?? 0;
  }

  /** Agrega un producto. Si ya estaba, suma la cantidad (tope 10) y actualiza su foto (precio, nombre). */
  addItem(product: ProductSnapshot, quantity: number, now: Date): void {
    assertValidQuantity(quantity);
    const unitPrice = Money.of(product.unitPrice);
    const existing = this._items.find((i) => i.productId === product.productId);
    if (existing) {
      Object.assign(existing, { sku: product.sku, name: product.name, unitPrice, imageUrl: product.imageUrl });
      existing.quantity = Math.min(existing.quantity + quantity, MAX_QUANTITY_PER_LINE);
    } else {
      if (this._items.length >= MAX_CART_LINES) throw new CartLimitExceededError(MAX_CART_LINES);
      this._items.push({ productId: product.productId, sku: product.sku, name: product.name, unitPrice, quantity, imageUrl: product.imageUrl });
    }
    this._updatedAt = now;
  }

  setQuantity(productId: string, quantity: number, now: Date): void {
    assertValidQuantity(quantity);
    const item = this._items.find((i) => i.productId === productId);
    if (!item) throw new CartItemNotFoundError();
    item.quantity = quantity;
    this._updatedAt = now;
  }

  /** Quita un producto. Si no estaba, no pasa nada (idempotente). */
  removeItem(productId: string, now: Date): void {
    this._items = this._items.filter((i) => i.productId !== productId);
    this._updatedAt = now;
  }

  clear(now: Date): void {
    this._items = [];
    this._updatedAt = now;
  }

  /** Total en COP con los precios guardados en el carrito (0 si está vacío). */
  total(): number {
    return this._items.reduce((sum, i) => sum + i.unitPrice.multiply(i.quantity).amount, 0);
  }

  toSnapshot(): CartSnapshot {
    return {
      userId: this.userId,
      items: this._items.map((i) => ({ ...i, unitPrice: i.unitPrice.amount })),
      updatedAt: this._updatedAt,
    };
  }
}
