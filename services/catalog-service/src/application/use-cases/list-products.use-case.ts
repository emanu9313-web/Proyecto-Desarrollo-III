/**
 * PROPÓSITO: Caso de uso «listar productos» con paginación, búsqueda por texto, filtro por categoría,
 *   rango de precio y orden (RF-C01). Solo STAFF puede ver productos desactivados (CA-C01, CA-C08).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository y CategoryRepository; lo invoca ProductsController.
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import {
  type CategoryRepository, type Page, type ProductRepository, type ProductSort, type Requester, STAFF_ROLE,
} from '../ports/catalog.ports';

export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 50;

export interface ListProductsInput {
  query?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  page?: number;
  limit?: number;
  includeInactive?: boolean;
}

export class ListProductsUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
  ) {}

  async execute(input: ListProductsInput, requester: Requester): Promise<Page<ProductView>> {
    const page = input.page ?? 1;
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    if (!Number.isInteger(page) || page < 1) throw new ValidationError('La página debe ser un entero mayor o igual a 1');
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new ValidationError(`El tamaño de página debe estar entre 1 y ${MAX_PAGE_SIZE}`);
    }
    if (input.minPrice !== undefined && input.maxPrice !== undefined && input.minPrice > input.maxPrice) {
      throw new ValidationError('El precio mínimo no puede ser mayor que el máximo');
    }

    const result = await this.products.search(
      {
        query: input.query?.trim() || undefined,
        categoryId: input.categoryId,
        minPrice: input.minPrice,
        maxPrice: input.maxPrice,
        sort: input.sort,
        // Un estudiante o docente nunca ve productos desactivados, aunque lo pida.
        includeInactive: requester.role === STAFF_ROLE && input.includeInactive === true,
      },
      { page, limit },
    );

    // Se cargan las categorías una sola vez para armar la respuesta de cada producto.
    const categoryById = new Map((await this.categories.list()).map((c) => [c.id, c]));
    return { ...result, items: result.items.map((p) => toProductView(p, categoryById.get(p.categoryId) ?? null)) };
  }
}
