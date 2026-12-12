/**
 * PROPÓSITO: Formas de salida de los casos de uso de pedidos y sus mappers entidad → DTO. Los
 *   controladores (Fase 5) devuelven estas vistas; nunca exponen las entidades directamente.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: casos de uso del carrito y de pedidos; contrato de specs/05-orders-service/spec.md.
 * LIBRERÍAS: ninguna.
 */
import { Cart } from '../../domain/entities/cart.entity';
import { Order } from '../../domain/entities/order.entity';

export interface LineView {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  imageUrl: string | null;
}

export interface CartView {
  items: LineView[];
  itemCount: number;
  total: number;
  updatedAt: string | null;
}

export interface OrderView {
  id: string;
  orderNumber: string;
  status: string;
  items: LineView[];
  total: number;
  deliveryMethod: string;
  notes?: string;
  paymentId?: string;
  paymentReference?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Lo que payments-service necesita antes de cobrar (GET /internal/orders/:id). */
export interface OrderForPaymentView {
  id: string;
  userId: string;
  total: number;
  status: string;
}

export const EMPTY_CART_VIEW: CartView = { items: [], itemCount: 0, total: 0, updatedAt: null };

export function toCartView(cart: Cart): CartView {
  const items = cart.items.map((i) => ({
    productId: i.productId, sku: i.sku, name: i.name, unitPrice: i.unitPrice.amount, quantity: i.quantity,
    subtotal: i.unitPrice.multiply(i.quantity).amount, imageUrl: i.imageUrl,
  }));
  return { items, itemCount: items.reduce((n, i) => n + i.quantity, 0), total: cart.total(), updatedAt: cart.updatedAt.toISOString() };
}

export function toOrderView(order: Order): OrderView {
  const s = order.toSnapshot();
  return {
    id: s.id,
    orderNumber: s.orderNumber,
    status: s.status,
    items: s.items.map((i) => ({ ...i })),
    total: s.total,
    deliveryMethod: s.deliveryMethod,
    ...(s.notes ? { notes: s.notes } : {}),
    ...(s.paymentId ? { paymentId: s.paymentId, paymentReference: s.paymentReference, paidAt: s.paidAt?.toISOString() } : {}),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export function toOrderForPaymentView(order: Order): OrderForPaymentView {
  return { id: order.id, userId: order.userId, total: order.total.amount, status: order.status };
}
