/**
 * PROPÓSITO: Caso de uso «STAFF sube una imagen de producto» (RF-C06), máximo 6 por producto.
 *   El tipo (PNG/JPEG/WebP por firma real) y el tamaño (≤ 2 MB) los valida la infraestructura antes
 *   de llegar aquí (CA-C09); este caso de uso revisa el límite y guarda la URL.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository, CategoryRepository, ImageStorage y Clock;
 *   lo invoca ProductsController (POST /catalog/products/:id/images).
 * LIBRERÍAS: ninguna.
 */
import { MAX_PRODUCT_IMAGES } from '../../domain/entities/product.entity';
import { ProductNotFoundError, TooManyImagesError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import type { CategoryRepository, Clock, ImageFile, ImageStorage, ProductRepository } from '../ports/catalog.ports';

export class UploadProductImageUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
    private readonly storage: ImageStorage,
    private readonly clock: Clock,
  ) {}

  async execute(productId: string, file: ImageFile): Promise<ProductView> {
    const product = await this.products.findById(productId);
    if (!product) throw new ProductNotFoundError();
    // Se revisa el límite ANTES de guardar el archivo, para no dejar imágenes huérfanas en disco.
    if (!product.canAddImage) throw new TooManyImagesError(MAX_PRODUCT_IMAGES);

    const url = await this.storage.save(file);
    product.addImage(url, this.clock.now());
    await this.products.save(product);
    return toProductView(product, await this.categories.findById(product.categoryId));
  }
}
