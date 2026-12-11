/**
 * PROPÓSITO: Caso de uso «agregar un producto al carrito» (RF-O02, RF-O03). Antes de agregar consulta
 *   Catálogo para confirmar que el producto exista (404), esté activo (409) y tenga stock suficiente
 *   contando lo que ya hay en el carrito (409, CA-O04). Guarda una foto del producto (precio, nombre, imagen).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos CartRepository, CatalogGateway y Clock; lo invoca CartController
 *   (POST /orders/cart/items). CONEXIÓN: orders-service → catalog-service (GET /internal/products).
 * LIBRERÍAS: ninguna.
 */
import { Cart } from '../../domain/entities/cart.entity';
import { MAX_QUANTITY_PER_LINE, assertValidQuantity } from '../../domain/entities/cart-item.entity';
import { InsufficientStockError, ProductNotFoundError, ProductUnavailableError } from '../../domain/errors/orders.errors';
import { CartView, toCartView } from '../dto/orders.views';
import type { CartRepository, CatalogGateway, Clock } from '../ports/orders.ports';

export class AddItemToCartUseCase {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: CatalogGateway,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, productId: string, quantity: number): Promise<CartView> {
    // 1. Validar la cantidad antes de llamar a Catálogo (CA-O05).
    assertValidQuantity(quantity);

    // 2. Consultar el producto vigente en Catálogo (si Catálogo cae → CATALOG_UNAVAILABLE, 503).
    const [product] = await this.catalog.getProductsByIds([productId]);
    if (!product) throw new ProductNotFoundError();
    if (!product.isActive) throw new ProductUnavailableError([productId]);

    // 3. El stock debe alcanzar para la cantidad que quedará en el carrito (con tope 10).
    const cart = (await this.carts.findByUserId(userId)) ?? Cart.empty(userId, this.clock.now());
    const resulting = Math.min(cart.quantityOf(productId) + quantity, MAX_QUANTITY_PER_LINE);
    if (resulting > product.stock) throw new InsufficientStockError([productId]);

    cart.addItem({ productId, sku: product.sku, name: product.name, unitPrice: product.price, imageUrl: product.imageUrl }, quantity, this.clock.now());
    await this.carts.save(cart);
    return toCartView(cart);
  }
}
