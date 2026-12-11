/**
 * PROPÓSITO: Caso de uso «vaciar el carrito» (RF-O02). Es idempotente. El frontend pide confirmación
 *   antes de llamarlo.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto CartRepository; lo invoca CartController (DELETE /orders/cart).
 * LIBRERÍAS: ninguna.
 */
import { CartView, EMPTY_CART_VIEW } from '../dto/orders.views';
import type { CartRepository } from '../ports/orders.ports';

export class ClearCartUseCase {
  constructor(private readonly carts: CartRepository) {}

  async execute(userId: string): Promise<CartView> {
    await this.carts.delete(userId);
    return { ...EMPTY_CART_VIEW };
  }
}
