/**
 * PUERTO del módulo "pagos" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MockPaymentRepository; cuando exista payments-service procesará el pago (simulado o con pasarela).
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
 */
/** Datos de entrega que el usuario llena en el checkout. */
export interface CheckoutDetails {
  fullName: string;
  email: string;
  address: string;
  deliveryMethod: string;
}

export interface PaymentRepository {
  checkout(details: CheckoutDetails): Promise<{ status: 'SIMULATED' }>;
}
