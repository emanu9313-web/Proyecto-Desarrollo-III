/**
 * PROPÓSITO: Caso de uso «ver el detalle de un pedido propio» (RF-O05). Si el pedido es de otro usuario
 *   responde ORDER_NOT_FOUND, igual que si no existiera, para no revelar pedidos ajenos (CA-O06, CA-O12).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto OrderRepository; lo invoca OrdersController (GET /orders/:id).
 * LIBRERÍAS: ninguna.
 */
import { OrderNotFoundError } from '../../domain/errors/orders.errors';
import { OrderView, toOrderView } from '../dto/orders.views';
import type { OrderRepository } from '../ports/orders.ports';

export class GetOrderUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.orders.findByIdAndUser(orderId, userId);
    if (!order) throw new OrderNotFoundError();
    return toOrderView(order);
  }
}
