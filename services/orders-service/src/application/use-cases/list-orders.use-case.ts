/**
 * PROPÓSITO: Caso de uso «mi historial de pedidos» (RF-O05): solo los pedidos del usuario del token,
 *   paginados y del más nuevo al más antiguo (CA-O12).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto OrderRepository; lo invoca OrdersController (GET /orders).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../../domain/errors/orders.errors';
import { OrderView, toOrderView } from '../dto/orders.views';
import type { OrderRepository, Page } from '../ports/orders.ports';

export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 50;

export class ListOrdersUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(userId: string, input: { page?: number; limit?: number }): Promise<Page<OrderView>> {
    const page = input.page ?? 1;
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    if (!Number.isInteger(page) || page < 1) throw new ValidationError('La página debe ser un entero mayor o igual a 1');
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new ValidationError(`El tamaño de página debe estar entre 1 y ${MAX_PAGE_SIZE}`);
    }
    const result = await this.orders.listByUser(userId, { page, limit });
    return { ...result, items: result.items.map(toOrderView) };
  }
}
