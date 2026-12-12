/**
 * PROPÓSITO: Caso de uso ProcessPayment: paga un pedido propio con tarjeta o PSE simulados. Es una SAGA con
 *   compensación:
 *     1. Valida los datos (sin red ni base de datos si algo falla → 400).
 *     2. Consulta el pedido a Pedidos; el monto SIEMPRE es el total del pedido, nunca lo manda el cliente.
 *     3. Cobra en la pasarela simulada. Rechazado → 402; error → 503 (el intento queda guardado).
 *     4. Aprobado → guarda primero el pago (el índice único impide un segundo aprobado → reembolso + 409).
 *     5. Pide a Pedidos marcar el pedido PAID. Si no puede → REEMBOLSO simulado automático + error.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: los puertos PaymentRepository, PaymentProcessor, OrdersGateway, IdGenerator y Clock, y
 *   (Fase 7) POST /payments.
 * LIBRERÍAS: ninguna.
 */
import { Payment } from '../../domain/entities/payment.entity';
import {
  FieldIssue, OrderAlreadyPaidError, OrderNotFoundError, OrderNotPayableError, PaymentDeclinedError,
  PaymentGatewayError, ValidationError,
} from '../../domain/errors/payments.errors';
import { CardExpiry } from '../../domain/value-objects/card-expiry.vo';
import { CardNumber } from '../../domain/value-objects/card-number.vo';
import { Cvv } from '../../domain/value-objects/cvv.vo';
import { Money } from '../../domain/value-objects/money.vo';
import { isPaymentMethod, PaymentMethod } from '../../domain/value-objects/payment-status.vo';
import { messageFor, PaymentView, toPaymentView } from '../dto/payments.views';
import {
  ChargeRequest, Clock, DuplicateApprovedPaymentError, IdGenerator, OrdersGateway, PaymentProcessor, PaymentRepository,
} from '../ports/payments.ports';
import { isKnownBank } from './get-payment-methods.use-case';

export interface ProcessPaymentInput {
  orderId: string;
  method: string;
  card?: { holderName?: string; number?: unknown; expMonth?: unknown; expYear?: unknown; cvv?: unknown };
  pse?: { bankCode?: unknown };
}

/** Datos ya validados del medio de pago. El número completo solo vive aquí, en memoria. */
type ValidatedMethod =
  | { method: 'CARD'; card: CardNumber }
  | { method: 'PSE'; bankCode: string };

export class ProcessPaymentUseCase {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly processor: PaymentProcessor,
    private readonly orders: OrdersGateway,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: ProcessPaymentInput): Promise<PaymentView> {
    // [BLOQUE] 1. Validación (CA-P05): si algo falla no se llama a nadie ni se guarda nada.
    const validated = this.validate(input);

    // [BLOQUE] 2. El pedido: debe existir, ser del usuario y estar pendiente (CA-P06, CA-P07).
    const order = await this.orders.getOrder(input.orderId);
    if (order.userId !== userId) throw new OrderNotFoundError();
    if (order.status === 'PAID') throw new OrderAlreadyPaidError();
    if (order.status !== 'PENDING_PAYMENT') throw new OrderNotPayableError();
    const amount = Money.of(order.total); // RF-P02: el monto lo define Pedidos.

    // [BLOQUE] 3. Cobro en la pasarela (simulada).
    const paymentId = this.ids.next();
    const request: ChargeRequest = {
      paymentId,
      method: validated.method,
      amount: amount.amount,
      ...(validated.method === 'CARD'
        ? { cardNumber: validated.card.reveal(), cardBrand: validated.card.brand, cardLast4: validated.card.last4 }
        : { bankCode: validated.bankCode }),
    };
    const result = await this.processor.charge(request).catch(() => {
      throw new PaymentGatewayError();
    });

    const payment = Payment.record({
      id: paymentId,
      reference: this.ids.reference(),
      orderId: order.id,
      userId,
      amount,
      method: validated.method,
      ...(validated.method === 'CARD'
        ? { cardBrand: validated.card.brand, cardLast4: validated.card.last4 }
        : { bankCode: validated.bankCode }),
      outcome: result.outcome,
      authorizationCode: result.authorizationCode,
      failureCode: result.failureCode,
    }, this.clock.now());

    // [BLOQUE] Rechazado (CA-P02, CA-P03) o error de pasarela (CA-P04): se guarda el intento; el pedido no cambia.
    if (result.outcome === 'DECLINED') {
      await this.payments.save(payment);
      throw new PaymentDeclinedError(messageFor('DECLINED', payment.failureCode), payment.id, payment.failureCode!);
    }
    if (result.outcome === 'FAILED') {
      await this.payments.save(payment);
      throw new PaymentGatewayError(payment.id, payment.failureCode);
    }

    // [BLOQUE] 4. Aprobado: se guarda ANTES de avisar a Pedidos. Si ya había otro aprobado (CA-P09)
    // se reembolsa este cobro y se responde 409.
    try {
      await this.payments.save(payment);
    } catch (error) {
      if (!(error instanceof DuplicateApprovedPaymentError)) throw error;
      await this.compensate(payment);
      throw new OrderAlreadyPaidError({ paymentId: payment.id });
    }

    // [BLOQUE] 5. Marcar el pedido como pagado. Si falla (red, cancelado entre medias, pagado con otro
    // pago…) → reembolso simulado automático y se propaga el error (CA-P10, CA-P11).
    try {
      await this.orders.markPaid(order.id, payment.id, payment.reference);
    } catch (error) {
      await this.compensate(payment);
      throw error;
    }
    return toPaymentView(payment);
  }

  /** Compensación: reembolso simulado y el pago queda REFUNDED. */
  private async compensate(payment: Payment): Promise<void> {
    await this.processor.refund(payment.authorizationCode!);
    payment.refund(this.clock.now());
    await this.payments.save(payment);
  }

  private validate(input: ProcessPaymentInput): ValidatedMethod {
    if (typeof input.orderId !== 'string' || !input.orderId.trim()) {
      throw new ValidationError('Falta el pedido a pagar', [{ field: 'orderId', code: 'REQUIRED', message: 'orderId es obligatorio' }]);
    }
    if (!isPaymentMethod(input.method)) {
      throw new ValidationError('Método de pago no soportado', [{ field: 'method', code: 'INVALID_METHOD', message: 'Usa CARD o PSE' }]);
    }
    const method: PaymentMethod = input.method;

    if (method === 'PSE') {
      if (!input.pse) throw new ValidationError('Faltan los datos de PSE', [{ field: 'pse', code: 'REQUIRED', message: 'pse es obligatorio con PSE' }]);
      if (!isKnownBank(input.pse.bankCode)) {
        throw new ValidationError('Banco no válido', [{ field: 'pse.bankCode', code: 'INVALID_BANK', message: 'Elige uno de los bancos de prueba' }]);
      }
      return { method, bankCode: input.pse.bankCode as string };
    }

    const card = input.card;
    if (!card) throw new ValidationError('Faltan los datos de la tarjeta', [{ field: 'card', code: 'REQUIRED', message: 'card es obligatorio con CARD' }]);
    // Se reportan TODOS los campos con error a la vez; los mensajes nunca repiten el dato enviado.
    const issues: FieldIssue[] = [];
    const number = CardNumber.tryParse(card.number);
    if (!number) issues.push({ field: 'card.number', code: 'INVALID_CARD_NUMBER', message: 'Número de tarjeta inválido (solo Visa o Mastercard)' });
    const expiry = CardExpiry.tryParse(card.expMonth, card.expYear);
    if (!expiry) issues.push({ field: 'card.expiry', code: 'INVALID_EXPIRY', message: 'Fecha de vencimiento inválida' });
    else if (expiry.isExpiredAt(this.clock.now())) issues.push({ field: 'card.expiry', code: 'CARD_EXPIRED', message: 'La tarjeta está vencida' });
    if (!Cvv.isValid(card.cvv)) issues.push({ field: 'card.cvv', code: 'INVALID_CVV', message: 'El CVV debe tener 3 dígitos' });
    if (issues.length) throw new ValidationError('Los datos de la tarjeta no son válidos', issues);
    return { method, card: number! };
  }
}
