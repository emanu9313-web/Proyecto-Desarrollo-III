/**
 * PROPÓSITO: Caso de uso «ver mi carrito» (RF-O01). Si el usuario todavía no tiene carrito, devuelve uno
 *   vacío (CA-O01). No llama a Catálogo, así que funciona aunque Catálogo esté caído (CA-O10).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto CartRepository; lo invoca CartController (GET /orders/cart).
 * LIBRERÍAS: ninguna.
 */
import { CartView, EMPTY_CART_VIEW, toCartView } from '../dto/orders.views';
import type { CartRepository } from '../ports/orders.ports';

export class GetCartUseCase {
  constructor(private readonly carts: CartRepository) {}

  async execute(userId: string): Promise<CartView> {
    const cart = await this.carts.findByUserId(userId);
    return cart ? toCartView(cart) : { ...EMPTY_CART_VIEW };
  }
}
