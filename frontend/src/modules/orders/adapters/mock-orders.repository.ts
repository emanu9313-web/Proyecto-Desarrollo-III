/** ADAPTADOR MOCK de pedidos: por ahora siempre devuelve una lista vacía. */
import { OrdersRepository } from '../ports/orders.repository';

export class MockOrdersRepository implements OrdersRepository {
  async list() { return []; }
}

export const ordersRepository: OrdersRepository = new MockOrdersRepository();
