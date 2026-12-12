/**
 * PROPÓSITO: Estados y métodos de un pago, y la regla de transición: la ÚNICA permitida es
 *   APPROVED → REFUNDED (reembolso simulado automático cuando Pedidos no pudo marcar el pedido).
 * CAPA: domain (Entities).
 * SE CONECTA CON: la entidad Payment.
 * LIBRERÍAS: ninguna.
 */

export const PAYMENT_STATUSES = ['APPROVED', 'DECLINED', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ['CARD', 'PSE'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return from === 'APPROVED' && to === 'REFUNDED';
}
