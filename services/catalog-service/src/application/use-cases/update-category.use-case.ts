/**
 * PROPÓSITO: Caso de uso «STAFF edita una categoría» (RF-C04). Al renombrarla se recalcula el slug y
 *   se verifica que no choque con otra categoría (sí puede coincidir con la suya propia).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto CategoryRepository; lo invoca CategoriesController.
 * LIBRERÍAS: ninguna.
 */
import { CategoryNotFoundError, DuplicateCategoryError } from '../../domain/errors/catalog.errors';
import { CategoryView, toCategoryView } from '../dto/catalog.views';
import type { CategoryRepository } from '../ports/catalog.ports';

export class UpdateCategoryUseCase {
  constructor(private readonly categories: CategoryRepository) {}

  async execute(id: string, changes: { name?: string; description?: string }): Promise<CategoryView> {
    const category = await this.categories.findById(id);
    if (!category) throw new CategoryNotFoundError();
    category.update(changes);
    const owner = await this.categories.findBySlug(category.slug);
    if (owner && owner.id !== category.id) throw new DuplicateCategoryError();
    await this.categories.save(category);
    return toCategoryView(category);
  }
}
