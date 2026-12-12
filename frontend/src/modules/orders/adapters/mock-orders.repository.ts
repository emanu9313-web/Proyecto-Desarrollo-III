/**
 * PROPÓSITO: Pedidos simulados de la Entrega 1; reemplazado por http-orders.repository.
 * CAPA: Adaptador (mock)
 * SE CONECTA CON: Implementa OrdersRepository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { OrdersRepository } from '../ports/orders.repository';

export class MockOrdersRepository implements OrdersRepository {
  async list() { return []; }
}

export const ordersRepository: OrdersRepository = new MockOrdersRepository();
