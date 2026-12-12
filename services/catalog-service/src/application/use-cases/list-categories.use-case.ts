/**
 * PROPÓSITO: Caso de uso «listar categorías» (RF-C04), ordenadas por nombre. Lo usan el filtro
 *   del catálogo y el panel de administración.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto CategoryRepository; lo invoca CategoriesController.
 * LIBRERÍAS: ninguna.
 */
import { CategoryView, toCategoryView } from '../dto/catalog.views';
import type { CategoryRepository } from '../ports/catalog.ports';

export class ListCategoriesUseCase {
  constructor(private readonly categories: CategoryRepository) {}

  async execute(): Promise<CategoryView[]> {
    return (await this.categories.list()).map(toCategoryView);
  }
}
