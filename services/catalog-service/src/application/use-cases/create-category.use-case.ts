/**
 * PROPÓSITO: Caso de uso «STAFF crea una categoría» (RF-C04). No permite dos categorías con el
 *   mismo nombre, sin importar tildes ni mayúsculas (se compara por slug).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos CategoryRepository e IdGenerator; lo invoca CategoriesController.
 * LIBRERÍAS: ninguna.
 */
import { Category } from '../../domain/entities/category.entity';
import { DuplicateCategoryError } from '../../domain/errors/catalog.errors';
import { CategoryView, toCategoryView } from '../dto/catalog.views';
import type { CategoryRepository, IdGenerator } from '../ports/catalog.ports';

export class CreateCategoryUseCase {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: { name: string; description?: string }): Promise<CategoryView> {
    const category = Category.create({ id: this.ids.next(), ...input });
    if (await this.categories.findBySlug(category.slug)) throw new DuplicateCategoryError();
    await this.categories.save(category);
    return toCategoryView(category);
  }
}
