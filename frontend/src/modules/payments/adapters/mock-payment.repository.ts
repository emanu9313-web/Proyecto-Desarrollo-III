/**
 * PROPÓSITO: Pago simulado en el navegador de la Entrega 1; reemplazado por http-payment.repository.
 * CAPA: Adaptador (mock)
 * SE CONECTA CON: Implementa PaymentRepository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { PaymentRepository } from '../ports/payment.repository';

export class MockPaymentRepository implements PaymentRepository {
  async checkout(_details: { fullName: string; email: string; address: string; deliveryMethod: string }) {
    return { status: 'SIMULATED' as const };
  }
}

export const paymentRepository: PaymentRepository = new MockPaymentRepository();
