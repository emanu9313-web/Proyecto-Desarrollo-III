/**
 * PROPÓSITO: Contrato de pedidos de la Entrega 1.
 * CAPA: Puerto
 * SE CONECTA CON: Lo implementa mock-orders.repository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
export interface OrderSummary {
  id: string;
  date: string;
  status: 'PENDING' | 'COMPLETED';
  total: number;
}

export interface OrdersRepository {
  list(): Promise<OrderSummary[]>;
}
