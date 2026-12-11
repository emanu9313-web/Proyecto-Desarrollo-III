/**
 * PROPÓSITO: Caso de uso «quitar un producto del carrito» (RF-O02). Es idempotente: si el producto ya
 *   no estaba, responde el carrito tal como está. No necesita a Catálogo.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos CartRepository y Clock; lo invoca CartController (DELETE /orders/cart/items/:productId).
 * LIBRERÍAS: ninguna.
 */
import { CartView, EMPTY_CART_VIEW, toCartView } from '../dto/orders.views';
import type { CartRepository, Clock } from '../ports/orders.ports';

export class RemoveCartItemUseCase {
  constructor(
    private readonly carts: CartRepository,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, productId: string): Promise<CartView> {
    const cart = await this.carts.findByUserId(userId);
    if (!cart) return { ...EMPTY_CART_VIEW };
    cart.removeItem(productId, this.clock.now());
    await this.carts.save(cart);
    return toCartView(cart);
  }
}
