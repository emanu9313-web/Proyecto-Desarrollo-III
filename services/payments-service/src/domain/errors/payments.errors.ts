/**
 * PROPÓSITO: Errores de negocio de pagos, cada uno con un código estable (SNAKE_CASE) que el frontend
 *   interpreta. Los mensajes nunca incluyen datos de la tarjeta.
 * CAPA: domain (Entities) — no depende de NestJS ni de HTTP.
 * SE CONECTA CON: value objects, la entidad Payment, los casos de uso y (Fase 7) el filtro HTTP, que
 *   convierte cada código en su estado HTTP (402, 404, 409, 503…).
 * LIBRERÍAS: ninguna.
 */

export abstract class PaymentsError extends Error {
  abstract readonly code: string;

  constructor(message: string, readonly details?: unknown) {
    super(message);
    this.name = new.target.name;
  }
}

/** Un campo de la validación de pago que falló (por ejemplo card.number → INVALID_CARD_NUMBER). */
export interface FieldIssue {
  field: string;
  code: string;
  message: string;
}

/** Datos de pago inválidos → 400 (CA-P05). details = lista de FieldIssue. */
export class ValidationError extends PaymentsError {
  readonly code = 'VALIDATION_ERROR';
  constructor(message: string, readonly issues: FieldIssue[] = []) {
    super(message, issues.length ? issues : undefined);
  }
}

/** La pasarela simulada rechazó el pago → 402 (CA-P02, CA-P03). */
export class PaymentDeclinedError extends PaymentsError {
  readonly code = 'PAYMENT_DECLINED';
  constructor(message: string, paymentId: string, failureCode: string) {
    super(message, { paymentId, failureCode });
  }
}

/** La pasarela simulada tuvo un error técnico → 503 (CA-P04). */
export class PaymentGatewayError extends PaymentsError {
  readonly code = 'PAYMENT_GATEWAY_ERROR';
  constructor(paymentId?: string, failureCode = 'PROCESSING_ERROR') {
    super('La pasarela de pagos simulada tuvo un error. Intenta de nuevo', paymentId ? { paymentId, failureCode } : undefined);
  }
}

/** Pedidos no respondió (red o timeout) → 503 (CA-P10). */
export class OrdersUnavailableError extends PaymentsError {
  readonly code = 'ORDERS_UNAVAILABLE';
  constructor(details?: unknown) {
    super('El servicio de pedidos no está disponible. Intenta de nuevo en un momento', details);
  }
}

/** El pedido no existe o es de otro usuario → 404 (CA-P06). */
export class OrderNotFoundError extends PaymentsError {
  readonly code = 'ORDER_NOT_FOUND';
  constructor() {
    super('Pedido no encontrado');
  }
}

/** El pago no existe o es de otro usuario → 404 (CA-P12). */
export class PaymentNotFoundError extends PaymentsError {
  readonly code = 'PAYMENT_NOT_FOUND';
  constructor() {
    super('Pago no encontrado');
  }
}

/** El pedido ya está pagado → 409 (CA-P07, CA-P09). */
export class OrderAlreadyPaidError extends PaymentsError {
  readonly code = 'ORDER_ALREADY_PAID';
  constructor(details?: unknown) {
    super('Este pedido ya fue pagado', details);
  }
}

/** El pedido está cancelado (o ya no admite pago) → 409 (CA-P07, CA-P11). */
export class OrderNotPayableError extends PaymentsError {
  readonly code = 'ORDER_NOT_PAYABLE';
  constructor(details?: unknown) {
    super('Este pedido ya no se puede pagar', details);
  }
}

/** Transición de estado no permitida en un pago (solo APPROVED → REFUNDED) → 409. */
export class InvalidPaymentStateError extends PaymentsError {
  readonly code = 'INVALID_PAYMENT_STATE';
  constructor(from: string, to: string) {
    super(`Un pago ${from} no puede pasar a ${to}`);
  }
}
