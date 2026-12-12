/**
 * PROPÓSITO: Contrato de pagos de la Entrega 1.
 * CAPA: Puerto
 * SE CONECTA CON: Lo implementa mock-payment.repository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
export interface CheckoutDetails {
  fullName: string;
  email: string;
  address: string;
  deliveryMethod: string;
}

export interface PaymentRepository {
  checkout(details: CheckoutDetails): Promise<{ status: 'SIMULATED' }>;
}
