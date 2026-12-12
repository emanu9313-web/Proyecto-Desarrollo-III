/**
 * PROPÓSITO: Puertos (interfaces) que necesitan los casos de uso de pagos, con sus tokens Symbol para la
 *   inyección de dependencias. Los casos de uso dependen de ESTAS abstracciones, nunca de Mongo, de fetch
 *   ni de la pasarela concreta (inversión de dependencias).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: (Fase 7) MongoPaymentRepository, SimulatedPaymentProcessor, HttpOrdersGateway,
 *   UuidIdGenerator y SystemClock, que los implementan; en las pruebas, los fakes de test/fakes.
 * LIBRERÍAS: ninguna.
 */
import type { Payment } from '../../domain/entities/payment.entity';
import type { ChargeOutcome } from '../../domain/entities/payment.entity';
import type { CardBrand } from '../../domain/value-objects/card-number.vo';
import type { PaymentMethod } from '../../domain/value-objects/payment-status.vo';

export const PAYMENT_REPOSITORY = Symbol('PAYMENT_REPOSITORY');
export const PAYMENT_PROCESSOR = Symbol('PAYMENT_PROCESSOR');
export const ORDERS_GATEWAY = Symbol('ORDERS_GATEWAY');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');

/**
 * Lo lanza el repositorio si ya existe un pago APPROVED para el mismo pedido (índice único parcial en
 * MongoDB). Es la barrera final contra el doble cobro, incluso con peticiones concurrentes (CA-P09).
 */
export class DuplicateApprovedPaymentError extends Error {
  constructor(readonly orderId: string) {
    super(`Ya existe un pago aprobado para el pedido ${orderId}`);
    this.name = 'DuplicateApprovedPaymentError';
  }
}

export interface PaymentRepository {
  /** Inserta o actualiza. Lanza DuplicateApprovedPaymentError si viola "un aprobado por pedido". */
  save(payment: Payment): Promise<void>;
  findById(id: string): Promise<Payment | null>;
  /** Intentos de un pedido, del más nuevo al más antiguo. */
  findByOrder(orderId: string): Promise<Payment[]>;
}

/**
 * Datos para que la pasarela decida el resultado. cardNumber viaja SOLO en memoria durante la llamada
 * (la simulación lo compara con las tarjetas de prueba); nunca se guarda ni se registra.
 */
export interface ChargeRequest {
  paymentId: string;
  method: PaymentMethod;
  amount: number;
  cardNumber?: string;
  cardBrand?: CardBrand;
  cardLast4?: string;
  bankCode?: string;
}

export interface ChargeResult {
  outcome: ChargeOutcome;
  failureCode?: string;
  authorizationCode?: string;
}

/** La "pasarela": hoy simulada; mañana podría ser una real sin cambiar los casos de uso. */
export interface PaymentProcessor {
  charge(request: ChargeRequest): Promise<ChargeResult>;
  /** Reembolso simulado de un cobro aprobado (siempre tiene éxito). */
  refund(authorizationCode: string): Promise<void>;
}

/** Lo que Pagos necesita saber de un pedido (GET /internal/orders/:id). */
export interface OrderForPayment {
  id: string;
  userId: string;
  total: number;
  status: 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED' | string;
}

/**
 * Pedidos, visto desde Pagos. El adaptador traduce: 404 → OrderNotFoundError; 409 → OrderNotPayableError u
 * OrderAlreadyPaidError; red/timeout (tras un reintento) → OrdersUnavailableError.
 */
export interface OrdersGateway {
  getOrder(orderId: string): Promise<OrderForPayment>;
  markPaid(orderId: string, paymentId: string, paymentReference: string): Promise<void>;
}

export interface IdGenerator {
  /** UUID del pago. */
  next(): string;
  /** Referencia visible: PAY- + 8 caracteres alfanuméricos en mayúscula. */
  reference(): string;
}

export interface Clock {
  now(): Date;
}
