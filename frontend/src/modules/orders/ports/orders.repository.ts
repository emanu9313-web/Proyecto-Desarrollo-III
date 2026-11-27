/**
 * PUERTO del módulo "pedidos" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MockOrdersRepository; cuando exista orders-service devolverá el historial real del usuario.
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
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
