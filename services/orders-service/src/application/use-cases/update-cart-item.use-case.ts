/**
 * PROPÓSITO: Caso de uso «cambiar la cantidad de un producto del carrito» (RF-O02). Revisa en Catálogo
 *   que el producto siga activo y que el stock alcance para la nueva cantidad (CA-O04).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos CartRepository, CatalogGateway y Clock; lo invoca CartController
 *   (PATCH /orders/cart/items/:productId). CONEXIÓN: orders-service → catalog-service.
 * LIBRERÍAS: ninguna.
 */
import { assertValidQuantity } from '../../domain/entities/cart-item.entity';
import { CartItemNotFoundError, InsufficientStockError, ProductUnavailableError } from '../../domain/errors/orders.errors';
import { CartView, toCartView } from '../dto/orders.views';
import type { CartRepository, CatalogGateway, Clock } from '../ports/orders.ports';

export class UpdateCartItemUseCase {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: CatalogGateway,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, productId: string, quantity: number): Promise<CartView> {
    assertValidQuantity(quantity);
    const cart = await this.carts.findByUserId(userId);
    if (!cart || cart.quantityOf(productId) === 0) throw new CartItemNotFoundError();

    const [product] = await this.catalog.getProductsByIds([productId]);
    if (!product || !product.isActive) throw new ProductUnavailableError([productId]);
    if (quantity > product.stock) throw new InsufficientStockError([productId]);

    cart.setQuantity(productId, quantity, this.clock.now());
    await this.carts.save(cart);
    return toCartView(cart);
  }
}
