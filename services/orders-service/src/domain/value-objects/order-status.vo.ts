/**
 * PROPÓSITO: Estados posibles de un pedido y las únicas transiciones permitidas:
 *   PENDING_PAYMENT → PAID   (solo lo activa payments-service por el endpoint interno)
 *   PENDING_PAYMENT → CANCELLED
 * CAPA: domain (Entities).
 * SE CONECTA CON: Order, que usa canTransition() antes de cambiar de estado.
 * LIBRERÍAS: ninguna.
 */
export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED';

export type DeliveryMethod = 'PICKUP_ON_CAMPUS';

/** Único método de entrega en esta entrega: la tienda es solo para la comunidad Univalle. */
export const DELIVERY_METHODS: readonly DeliveryMethod[] = ['PICKUP_ON_CAMPUS'];

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED[from].includes(to);
}
