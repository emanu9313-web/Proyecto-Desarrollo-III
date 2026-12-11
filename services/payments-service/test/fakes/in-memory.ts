/**
 * PROPÓSITO: Dobles de prueba (fakes) de los puertos de pagos: repositorio en memoria (con la regla de
 *   "un solo APPROVED por pedido"), pasarela falsa determinística, Pedidos falso configurable, ids
 *   secuenciales y reloj fijo. Permiten probar los casos de uso sin base de datos ni red.
 * CAPA: pruebas (implementan los puertos de application).
 * SE CONECTA CON: application/ports/payments.ports.ts y las pruebas *.spec.ts / E2E.
 * LIBRERÍAS: ninguna.
 */
import { Payment } from '../../src/domain/entities/payment.entity';
import { OrdersUnavailableError, OrderNotFoundError } from '../../src/domain/errors/payments.errors';
import {
  ChargeRequest, ChargeResult, Clock, DuplicateApprovedPaymentError, IdGenerator, OrderForPayment, OrdersGateway,
  PaymentProcessor, PaymentRepository,
} from '../../src/application/ports/payments.ports';

export class InMemoryPaymentRepository implements PaymentRepository {
  readonly records = new Map<string, ReturnType<Payment['toSnapshot']>>();
  /** Si se define, save lanza este error (simula una falla de MongoDB). */
  failSave?: Error;

  async save(payment: Payment) {
    if (this.failSave) throw this.failSave;
    const snap = payment.toSnapshot();
    // Igual que el índice único parcial de MongoDB: un solo APPROVED por pedido.
    const clash = [...this.records.values()].some((r) => r.orderId === snap.orderId && r.status === 'APPROVED' && r.id !== snap.id);
    if (snap.status === 'APPROVED' && clash) throw new DuplicateApprovedPaymentError(snap.orderId);
    this.records.set(snap.id, snap);
  }

  async findById(id: string) {
    const snap = this.records.get(id);
    return snap ? Payment.restore(snap) : null;
  }

  async findByOrder(orderId: string) {
    return [...this.records.values()]
      .filter((r) => r.orderId === orderId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => Payment.restore(r));
  }
}

/** Pasarela falsa: decide por los últimos 4 dígitos o el banco, igual que las tablas de la spec. */
export class FakePaymentProcessor implements PaymentProcessor {
  readonly charges: ChargeRequest[] = [];
  readonly refunds: string[] = [];
  throwOnCharge = false;
  private seq = 0;

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    this.charges.push(request);
    if (this.throwOnCharge) throw new Error('pasarela caída');
    const byCard: Record<string, ChargeResult> = {
      '0002': { outcome: 'DECLINED', failureCode: 'CARD_DECLINED' },
      '9995': { outcome: 'DECLINED', failureCode: 'INSUFFICIENT_FUNDS' },
      '0119': { outcome: 'FAILED', failureCode: 'PROCESSING_ERROR' },
    };
    const byBank: Record<string, ChargeResult> = {
      BANCO_RECHAZADO: { outcome: 'DECLINED', failureCode: 'PSE_REJECTED' },
      BANCO_ERROR: { outcome: 'FAILED', failureCode: 'PROCESSING_ERROR' },
    };
    const decided = request.method === 'CARD' ? byCard[request.cardLast4 ?? ''] : byBank[request.bankCode ?? ''];
    if (decided) return decided;
    this.seq += 1;
    return { outcome: 'APPROVED', authorizationCode: String(100000 + this.seq) };
  }

  async refund(authorizationCode: string) {
    this.refunds.push(authorizationCode);
  }
}

/** Pedidos falso: guarda pedidos en memoria y puede simular caídas o respuestas 409. */
export class FakeOrdersGateway implements OrdersGateway {
  readonly orders = new Map<string, OrderForPayment>();
  readonly markPaidCalls: Array<{ orderId: string; paymentId: string; paymentReference: string }> = [];
  down = false;
  /** Si se define, markPaid lanza este error (red caída, pedido cancelado entre medias…). */
  markPaidError?: Error;

  add(order: Partial<OrderForPayment> & { id: string }) {
    this.orders.set(order.id, { userId: 'user-ana', total: 90000, status: 'PENDING_PAYMENT', ...order });
  }

  async getOrder(orderId: string) {
    if (this.down) throw new OrdersUnavailableError();
    const order = this.orders.get(orderId);
    if (!order) throw new OrderNotFoundError();
    return { ...order };
  }

  async markPaid(orderId: string, paymentId: string, paymentReference: string) {
    this.markPaidCalls.push({ orderId, paymentId, paymentReference });
    if (this.markPaidError) throw this.markPaidError;
    const order = this.orders.get(orderId);
    if (order) order.status = 'PAID';
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private n = 0;
  private r = 0;
  next() {
    this.n += 1;
    return `pay-${this.n}`;
  }
  reference() {
    this.r += 1;
    return `PAY-${String(this.r).padStart(8, '0')}`;
  }
}

export class FixedClock implements Clock {
  constructor(public current = new Date('2026-12-11T15:00:00.000Z')) {}
  now() {
    return new Date(this.current);
  }
  advance(ms: number) {
    this.current = new Date(this.current.getTime() + ms);
  }
}
