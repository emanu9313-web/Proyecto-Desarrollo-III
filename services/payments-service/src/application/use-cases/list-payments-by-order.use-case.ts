/**
 * PROPÓSITO: Caso de uso ListPaymentsByOrder (CA-P12): intentos de pago de un pedido, SOLO los del usuario
 *   del token, del más nuevo al más antiguo. Un pedido ajeno devuelve una lista vacía.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: PaymentRepository y (Fase 7) GET /payments/order/:orderId.
 * LIBRERÍAS: ninguna.
 */
import { toPaymentView } from '../dto/payments.views';
import type { PaymentRepository } from '../ports/payments.ports';

export class ListPaymentsByOrderUseCase {
  constructor(private readonly payments: PaymentRepository) {}

  async execute(userId: string, orderId: string) {
    const attempts = await this.payments.findByOrder(orderId);
    return attempts.filter((payment) => payment.belongsTo(userId)).map(toPaymentView);
  }
}
