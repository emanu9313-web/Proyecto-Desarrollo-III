/**
 * PROPÓSITO: Vistas de salida de pagos (lo que los casos de uso devuelven al controlador) y los mensajes
 *   para el usuario según el resultado. Ninguna vista incluye número completo, vencimiento ni CVV.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: los casos de uso de pagos y (Fase 7) PaymentsController.
 * LIBRERÍAS: ninguna.
 */
import type { Payment } from '../../domain/entities/payment.entity';
import type { CardBrand } from '../../domain/value-objects/card-number.vo';
import type { PaymentMethod, PaymentStatus } from '../../domain/value-objects/payment-status.vo';

export interface PaymentView {
  id: string;
  reference: string;
  orderId: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  cardBrand?: CardBrand;
  cardLast4?: string;
  bankCode?: string;
  authorizationCode?: string;
  failureCode?: string;
  createdAt: string;
  processedAt?: string;
  refundedAt?: string;
  message: string;
}

/** Mensaje para el usuario por cada failureCode de la pasarela simulada. */
export const FAILURE_MESSAGES: Record<string, string> = {
  CARD_DECLINED: 'Tarjeta rechazada (simulado)',
  INSUFFICIENT_FUNDS: 'Fondos insuficientes (simulado)',
  PSE_REJECTED: 'El banco rechazó el pago (simulado)',
  PROCESSING_ERROR: 'La pasarela simulada tuvo un error. Intenta de nuevo',
};

export function messageFor(status: PaymentStatus, failureCode?: string): string {
  if (status === 'APPROVED') return 'Pago aprobado (simulado)';
  if (status === 'REFUNDED') return 'Pago reembolsado automáticamente (simulado)';
  return FAILURE_MESSAGES[failureCode ?? ''] ?? 'El pago no fue aprobado (simulado)';
}

export function toPaymentView(payment: Payment): PaymentView {
  const s = payment.toSnapshot();
  return {
    id: s.id,
    reference: s.reference,
    orderId: s.orderId,
    amount: s.amount,
    method: s.method,
    status: s.status,
    ...(s.cardBrand ? { cardBrand: s.cardBrand, cardLast4: s.cardLast4 } : {}),
    ...(s.bankCode ? { bankCode: s.bankCode } : {}),
    ...(s.authorizationCode ? { authorizationCode: s.authorizationCode } : {}),
    ...(s.failureCode ? { failureCode: s.failureCode } : {}),
    createdAt: s.createdAt.toISOString(),
    ...(s.processedAt ? { processedAt: s.processedAt.toISOString() } : {}),
    ...(s.refundedAt ? { refundedAt: s.refundedAt.toISOString() } : {}),
    message: messageFor(s.status, s.failureCode),
  };
}
