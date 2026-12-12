/**
 * PROPÓSITO: Caso de uso GetPayment (CA-P12): detalle de un pago PROPIO. Si es de otro usuario responde
 *   igual que si no existiera (404), para no revelar que existe.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: PaymentRepository y (Fase 7) GET /payments/:id.
 * LIBRERÍAS: ninguna.
 */
import { PaymentNotFoundError } from '../../domain/errors/payments.errors';
import { toPaymentView } from '../dto/payments.views';
import type { PaymentRepository } from '../ports/payments.ports';

export class GetPaymentUseCase {
  constructor(private readonly payments: PaymentRepository) {}

  async execute(userId: string, paymentId: string) {
    const payment = await this.payments.findById(paymentId);
    if (!payment || !payment.belongsTo(userId)) throw new PaymentNotFoundError();
    return toPaymentView(payment);
  }
}
