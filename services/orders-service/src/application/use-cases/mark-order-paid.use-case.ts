/**
 * PROPÓSITO: Caso de uso interno «marcar el pedido como pagado» (RF-O07). Es la ÚNICA forma de que un
 *   pedido llegue a PAID: no existe un endpoint público para esto. Repetirlo con el mismo paymentId es
 *   idempotente (CA-O17); un pedido cancelado o pagado con otro pago responde 409 (CA-O18).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos OrderRepository y Clock; lo invoca InternalController
 *   (POST /internal/orders/:id/mark-paid). CONEXIÓN: payments-service → orders-service, con X-Internal-Key.
 * LIBRERÍAS: ninguna.
 */
import { OrderNotFoundError } from '../../domain/errors/orders.errors';
import type { Clock, OrderRepository } from '../ports/orders.ports';

export class MarkOrderPaidUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock,
  ) {}

  async execute(orderId: string, paymentId: string, paymentReference: string): Promise<{ id: string; status: 'PAID' }> {
    const order = await this.orders.findById(orderId);
    if (!order) throw new OrderNotFoundError();
    // markPaid devuelve false si ya estaba pagado con este mismo pago: no hay nada que guardar.
    if (order.markPaid(paymentId, paymentReference, this.clock.now())) await this.orders.save(order);
    return { id: order.id, status: 'PAID' };
  }
}
