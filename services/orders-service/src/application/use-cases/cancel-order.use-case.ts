/**
 * PROPÓSITO: Caso de uso «cancelar un pedido pendiente» (RF-O06). Primero libera el inventario en
 *   Catálogo y SOLO si eso funciona marca el pedido CANCELLED; si Catálogo falla, el pedido no cambia y se
 *   responde 503 para que el usuario reintente (CA-O14). Cancelar dos veces responde igual (CA-O13).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos OrderRepository, CatalogGateway y Clock; lo invoca OrdersController
 *   (POST /orders/:id/cancel). CONEXIÓN: orders-service → catalog-service (POST /internal/inventory/release).
 * LIBRERÍAS: ninguna.
 */
import { InvalidOrderStateError, OrderNotFoundError } from '../../domain/errors/orders.errors';
import { OrderView, toOrderView } from '../dto/orders.views';
import type { CatalogGateway, Clock, OrderRepository } from '../ports/orders.ports';

export class CancelOrderUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly catalog: CatalogGateway,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.orders.findByIdAndUser(orderId, userId);
    if (!order) throw new OrderNotFoundError();
    if (order.status === 'CANCELLED') return toOrderView(order);
    if (order.status === 'PAID') throw new InvalidOrderStateError('Un pedido pagado no se puede cancelar');

    // La reserva tiene el mismo id que el pedido. Si release falla, se lanza el error y el pedido no cambia.
    await this.catalog.release(order.id);
    order.cancel(this.clock.now());
    await this.orders.save(order);
    return toOrderView(order);
  }
}
