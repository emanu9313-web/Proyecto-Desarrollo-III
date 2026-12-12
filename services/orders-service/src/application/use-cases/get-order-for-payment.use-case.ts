/**
 * PROPÓSITO: Caso de uso interno «consultar un pedido antes de cobrar» (RF-O08). Pagos lo usa para saber
 *   el dueño, el total (el monto SIEMPRE sale de aquí, nunca del cliente) y el estado (CA-O16).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto OrderRepository; lo invoca InternalController (GET /internal/orders/:id).
 *   CONEXIÓN: payments-service → orders-service, solo red Docker, con X-Internal-Key.
 * LIBRERÍAS: ninguna.
 */
import { OrderNotFoundError } from '../../domain/errors/orders.errors';
import { OrderForPaymentView, toOrderForPaymentView } from '../dto/orders.views';
import type { OrderRepository } from '../ports/orders.ports';

export class GetOrderForPaymentUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(orderId: string): Promise<OrderForPaymentView> {
    const order = await this.orders.findById(orderId);
    if (!order) throw new OrderNotFoundError();
    return toOrderForPaymentView(order);
  }
}
