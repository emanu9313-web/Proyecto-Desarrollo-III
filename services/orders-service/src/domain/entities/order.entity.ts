/**
 * PROPÓSITO: Entidad Pedido. Guarda una instantánea de los productos con los precios del momento del
 *   checkout, calcula subtotales y total, y controla su ciclo de vida:
 *   PENDING_PAYMENT → PAID (markPaid, idempotente con el mismo paymentId) o → CANCELLED (cancel, idempotente).
 * CAPA: domain (Entities).
 * SE CONECTA CON: Checkout, CancelOrder y MarkOrderPaid (casos de uso); el repositorio Mongo (Fase 5).
 * LIBRERÍAS: ninguna.
 */
import {
  InvalidOrderStateError, OrderAlreadyPaidError, OrderNotPayableError, ValidationError,
} from '../errors/orders.errors';
import { Money } from '../value-objects/money.vo';
import { OrderNumber } from '../value-objects/order-number.vo';
import { DELIVERY_METHODS, DeliveryMethod, OrderStatus, canTransition } from '../value-objects/order-status.vo';
import { assertValidQuantity } from './cart-item.entity';

export const MAX_NOTES_LENGTH = 500;

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  unitPrice: Money;
  quantity: number;
  subtotal: Money;
  imageUrl: string | null;
}

export interface OrderLineInput {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string | null;
}

export interface OrderSnapshot {
  id: string;
  orderNumber: string;
  userId: string;
  items: Array<Omit<OrderItem, 'unitPrice' | 'subtotal'> & { unitPrice: number; subtotal: number }>;
  total: number;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  notes?: string;
  paymentId?: string;
  paymentReference?: string;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class Order {
  private constructor(
    readonly id: string,
    readonly orderNumber: OrderNumber,
    readonly userId: string,
    readonly items: OrderItem[],
    readonly total: Money,
    private _status: OrderStatus,
    readonly deliveryMethod: DeliveryMethod,
    readonly notes: string | undefined,
    private _paymentId: string | undefined,
    private _paymentReference: string | undefined,
    private _paidAt: Date | undefined,
    readonly createdAt: Date,
    private _updatedAt: Date,
  ) {}

  /** Crea un pedido nuevo en PENDING_PAYMENT con los precios recibidos (los vigentes de Catálogo). */
  static place(
    input: { id: string; orderNumber: string; userId: string; lines: OrderLineInput[]; deliveryMethod: DeliveryMethod; notes?: string },
    now: Date,
  ): Order {
    if (!input.lines.length) throw new ValidationError('El pedido debe tener al menos un producto');
    if (!DELIVERY_METHODS.includes(input.deliveryMethod)) throw new ValidationError('Método de entrega no disponible');
    const notes = input.notes?.trim() || undefined;
    if (notes && notes.length > MAX_NOTES_LENGTH) throw new ValidationError(`Las notas admiten máximo ${MAX_NOTES_LENGTH} caracteres`);

    const items = input.lines.map((line) => {
      assertValidQuantity(line.quantity);
      const unitPrice = Money.of(line.unitPrice);
      return { productId: line.productId, sku: line.sku, name: line.name, unitPrice, quantity: line.quantity, subtotal: unitPrice.multiply(line.quantity), imageUrl: line.imageUrl };
    });
    const total = items.slice(1).reduce((sum, i) => sum.add(i.subtotal), items[0].subtotal);
    return new Order(input.id, OrderNumber.create(input.orderNumber), input.userId, items, total, 'PENDING_PAYMENT',
      input.deliveryMethod, notes, undefined, undefined, undefined, now, now);
  }

  static restore(s: OrderSnapshot): Order {
    return new Order(
      s.id, OrderNumber.create(s.orderNumber), s.userId,
      s.items.map((i) => ({ ...i, unitPrice: Money.of(i.unitPrice), subtotal: Money.of(i.subtotal) })),
      Money.of(s.total), s.status, s.deliveryMethod, s.notes, s.paymentId, s.paymentReference, s.paidAt, s.createdAt, s.updatedAt,
    );
  }

  get status(): OrderStatus { return this._status; }
  get paymentId(): string | undefined { return this._paymentId; }
  get paymentReference(): string | undefined { return this._paymentReference; }
  get paidAt(): Date | undefined { return this._paidAt; }
  get updatedAt(): Date { return this._updatedAt; }

  /**
   * Marca el pedido como pagado (solo lo pide payments-service). Devuelve false si ya estaba pagado
   * con ese mismo paymentId (idempotencia, CA-O17).
   */
  markPaid(paymentId: string, paymentReference: string, now: Date): boolean {
    if (this._status === 'PAID') {
      if (this._paymentId === paymentId) return false;
      throw new OrderAlreadyPaidError();
    }
    if (!canTransition(this._status, 'PAID')) throw new OrderNotPayableError();
    this._status = 'PAID';
    this._paymentId = paymentId;
    this._paymentReference = paymentReference;
    this._paidAt = now;
    this._updatedAt = now;
    return true;
  }

  /** Cancela un pedido pendiente. Devuelve false si ya estaba cancelado (idempotencia, CA-O13). */
  cancel(now: Date): boolean {
    if (this._status === 'CANCELLED') return false;
    if (!canTransition(this._status, 'CANCELLED')) {
      throw new InvalidOrderStateError('Un pedido pagado no se puede cancelar');
    }
    this._status = 'CANCELLED';
    this._updatedAt = now;
    return true;
  }

  toSnapshot(): OrderSnapshot {
    return {
      id: this.id,
      orderNumber: this.orderNumber.value,
      userId: this.userId,
      items: this.items.map((i) => ({ ...i, unitPrice: i.unitPrice.amount, subtotal: i.subtotal.amount })),
      total: this.total.amount,
      status: this._status,
      deliveryMethod: this.deliveryMethod,
      ...(this.notes ? { notes: this.notes } : {}),
      ...(this._paymentId ? { paymentId: this._paymentId, paymentReference: this._paymentReference, paidAt: this._paidAt } : {}),
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    };
  }
}
