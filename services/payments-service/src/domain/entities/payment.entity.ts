/**
 * PROPÓSITO: Entidad Payment: un INTENTO de pago de un pedido con su resultado. Solo guarda datos seguros
 *   de la tarjeta (marca y últimos 4 dígitos): nunca el número completo, el vencimiento, el CVV ni el titular.
 *   Cada intento (aprobado, rechazado o con error) queda registrado.
 * CAPA: domain (Entities).
 * SE CONECTA CON: ProcessPayment (la crea y la reembolsa), los repositorios (toSnapshot/restore) y las vistas.
 * LIBRERÍAS: ninguna.
 */
import { InvalidPaymentStateError, ValidationError } from '../errors/payments.errors';
import type { CardBrand } from '../value-objects/card-number.vo';
import { Money } from '../value-objects/money.vo';
import { canTransition, PaymentMethod, PaymentStatus } from '../value-objects/payment-status.vo';

/** Resultado que entrega la pasarela (simulada) al cobrar. */
export type ChargeOutcome = 'APPROVED' | 'DECLINED' | 'FAILED';

export interface PaymentSnapshot {
  id: string;
  reference: string;
  orderId: string;
  userId: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  cardBrand?: CardBrand;
  cardLast4?: string;
  bankCode?: string;
  authorizationCode?: string;
  failureCode?: string;
  createdAt: Date;
  processedAt?: Date;
  refundedAt?: Date;
}

export interface RecordPaymentInput {
  id: string;
  reference: string;
  orderId: string;
  userId: string;
  amount: Money;
  method: PaymentMethod;
  cardBrand?: CardBrand;
  cardLast4?: string;
  bankCode?: string;
  outcome: ChargeOutcome;
  authorizationCode?: string;
  failureCode?: string;
}

const REFERENCE = /^PAY-[A-Z0-9]{8}$/;

export class Payment {
  private constructor(private state: PaymentSnapshot) {}

  /** Registra el resultado de un cobro. El estado inicial es el resultado de la pasarela. */
  static record(input: RecordPaymentInput, now: Date): Payment {
    if (!REFERENCE.test(input.reference)) throw new ValidationError('La referencia del pago no es válida');
    if (input.cardLast4 !== undefined && !/^\d{4}$/.test(input.cardLast4)) {
      throw new ValidationError('Los últimos 4 dígitos de la tarjeta no son válidos');
    }
    if (input.outcome === 'APPROVED' && !input.authorizationCode) {
      throw new ValidationError('Un pago aprobado necesita código de autorización');
    }
    if (input.outcome !== 'APPROVED' && !input.failureCode) {
      throw new ValidationError('Un pago no aprobado necesita el motivo (failureCode)');
    }
    return new Payment({
      id: input.id,
      reference: input.reference,
      orderId: input.orderId,
      userId: input.userId,
      amount: input.amount.amount,
      method: input.method,
      status: input.outcome,
      ...(input.cardBrand ? { cardBrand: input.cardBrand, cardLast4: input.cardLast4 } : {}),
      ...(input.bankCode ? { bankCode: input.bankCode } : {}),
      ...(input.outcome === 'APPROVED' ? { authorizationCode: input.authorizationCode } : { failureCode: input.failureCode }),
      createdAt: now,
      processedAt: now,
    });
  }

  static restore(snapshot: PaymentSnapshot): Payment {
    return new Payment({ ...snapshot });
  }

  get id() { return this.state.id; }
  get reference() { return this.state.reference; }
  get orderId() { return this.state.orderId; }
  get userId() { return this.state.userId; }
  get status() { return this.state.status; }
  get authorizationCode() { return this.state.authorizationCode; }
  get failureCode() { return this.state.failureCode; }

  belongsTo(userId: string): boolean {
    return this.state.userId === userId;
  }

  /** Reembolso simulado: solo un pago APPROVED puede pasar a REFUNDED. */
  refund(now: Date): void {
    if (!canTransition(this.state.status, 'REFUNDED')) {
      throw new InvalidPaymentStateError(this.state.status, 'REFUNDED');
    }
    this.state = { ...this.state, status: 'REFUNDED', refundedAt: now };
  }

  toSnapshot(): PaymentSnapshot {
    return { ...this.state };
  }
}
