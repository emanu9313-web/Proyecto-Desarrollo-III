/**
 * PROPÓSITO: Caso de uso «confirmar el pedido» (checkout, RF-O04). Es una SAGA: coordina pasos en dos
 *   servicios (Pedidos y Catálogo) sin transacción distribuida, y si algo falla a mitad de camino
 *   deshace lo hecho (compensación):
 *     1. Cargar el carrito (vacío → EMPTY_CART).
 *     2. Consultar precios, estado y stock vigentes en Catálogo (nunca se confía en el precio del carrito).
 *     3. Generar el id del pedido y usarlo como id de la reserva (así reservar es idempotente).
 *     4. Reservar inventario en Catálogo.
 *     5. Guardar el pedido PENDING_PAYMENT. Si falla → liberar la reserva (compensación) y relanzar.
 *     6. Vaciar el carrito.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos CartRepository, OrderRepository, CatalogGateway, IdGenerator y Clock;
 *   lo invoca OrdersController (POST /orders/checkout).
 *   CONEXIÓN: orders-service → catalog-service (GET /internal/products, POST /internal/inventory/reserve y release).
 * LIBRERÍAS: ninguna.
 */
import { Order } from '../../domain/entities/order.entity';
import { EmptyCartError, InsufficientStockError, ProductUnavailableError } from '../../domain/errors/orders.errors';
import { DeliveryMethod } from '../../domain/value-objects/order-status.vo';
import { OrderView, toOrderView } from '../dto/orders.views';
import type { CartRepository, CatalogGateway, Clock, IdGenerator, OrderRepository } from '../ports/orders.ports';

export interface CheckoutInput {
  deliveryMethod: DeliveryMethod;
  notes?: string;
}

export class CheckoutUseCase {
  constructor(
    private readonly carts: CartRepository,
    private readonly orders: OrderRepository,
    private readonly catalog: CatalogGateway,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: CheckoutInput): Promise<OrderView> {
    // 1. Carrito del usuario (siempre el del token, nunca uno que mande el cliente).
    const cart = await this.carts.findByUserId(userId);
    if (!cart || cart.isEmpty) throw new EmptyCartError();
    const items = cart.items;

    // 2. Precios y disponibilidad vigentes en Catálogo (si no responde → 503 y nada cambia, CA-O10).
    const products = new Map((await this.catalog.getProductsByIds(items.map((i) => i.productId))).map((p) => [p.id, p]));
    const unavailable = items.filter((i) => !products.get(i.productId)?.isActive).map((i) => i.productId);
    if (unavailable.length) throw new ProductUnavailableError(unavailable);
    const short = items.filter((i) => products.get(i.productId)!.stock < i.quantity).map((i) => i.productId);
    if (short.length) throw new InsufficientStockError(short);

    // 3. Se arma el pedido ANTES de reservar: si los datos son inválidos, no se toca el inventario.
    const orderId = this.ids.next();
    const order = Order.place({
      id: orderId,
      orderNumber: this.ids.orderNumber(),
      userId,
      deliveryMethod: input.deliveryMethod,
      notes: input.notes,
      lines: items.map((i) => {
        const p = products.get(i.productId)!;
        return { productId: p.id, sku: p.sku, name: p.name, unitPrice: p.price, quantity: i.quantity, imageUrl: p.imageUrl };
      }),
    }, this.clock.now());

    // 4. Reservar inventario. Si falla, todavía no hay nada que deshacer (CA-O09).
    await this.catalog.reserve(orderId, items.map((i) => ({ productId: i.productId, quantity: i.quantity })));

    // 5. Guardar el pedido; si falla, se libera la reserva y se informa el error original (CA-O11).
    try {
      await this.orders.save(order);
    } catch (error) {
      await this.catalog.release(orderId).catch(() => undefined);
      throw error;
    }

    // 6. Vaciar el carrito. Si esto fallara, el pedido ya es válido y se devuelve igual.
    cart.clear(this.clock.now());
    await this.carts.save(cart).catch(() => undefined);
    return toOrderView(order);
  }
}
