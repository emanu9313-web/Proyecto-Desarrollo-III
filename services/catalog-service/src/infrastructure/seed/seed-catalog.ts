/**
 * PROPÓSITO: Carga el catálogo de ejemplo al arrancar (RF-C08). Solo si NODE_ENV !== 'production' y de
 *   forma idempotente: si la categoría (por slug) o el producto (por SKU) ya existen, no los toca.
 *   Copia la imagen SVG de seed-assets/ a la carpeta de subidas para que se sirva igual que las demás.
 * CAPA: infrastructure (seed).
 * SE CONECTA CON: los puertos ProductRepository, CategoryRepository e IdGenerator; seed-data.ts;
 *   las carpetas SEED_ASSETS_DIR (origen) y UPLOADS_DIR (destino).
 * LIBRERÍAS:
 *  - @nestjs/common: OnApplicationBootstrap (NestJS lo llama al terminar de arrancar) y Logger.
 *  - fs/promises y path (Node): copiar las imágenes de ejemplo.
 */
import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { copyFile, mkdir } from 'fs/promises';
import { join, resolve } from 'path';
import { Category, slugify } from '../../domain/entities/category.entity';
import { Product } from '../../domain/entities/product.entity';
import {
  CATEGORY_REPOSITORY, type CategoryRepository, CLOCK, type Clock, ID_GENERATOR, type IdGenerator, PRODUCT_REPOSITORY, type ProductRepository,
} from '../../application/ports/catalog.ports';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './seed-data';

@Injectable()
export class SeedCatalog implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedCatalog.name);

  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository,
    @Inject(CATEGORY_REPOSITORY) private readonly categories: CategoryRepository,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') === 'production') return;

    // [BLOQUE] Categorías: se buscan por slug para no duplicarlas.
    const categoryIdByName = new Map<string, string>();
    for (const seed of SEED_CATEGORIES) {
      const existing = await this.categories.findBySlug(slugify(seed.name));
      if (existing) {
        categoryIdByName.set(seed.name, existing.id);
        continue;
      }
      const category = Category.create({ id: this.ids.next(), ...seed });
      await this.categories.save(category);
      categoryIdByName.set(seed.name, category.id);
    }

    // [BLOQUE] Productos: se buscan por SKU para no duplicarlos.
    let created = 0;
    for (const seed of SEED_PRODUCTS) {
      if (await this.products.findBySku(seed.sku)) continue;
      const now = this.clock.now();
      const product = Product.create(
        { id: this.ids.next(), sku: seed.sku, name: seed.name, description: seed.description, price: seed.price, stock: seed.stock, categoryId: categoryIdByName.get(seed.category)! },
        now,
      );
      const imageUrl = await this.copySeedImage(seed.sku);
      if (imageUrl) product.addImage(imageUrl, now);
      await this.products.save(product);
      created += 1;
    }
    this.logger.log(`Catálogo de desarrollo listo (${created} productos nuevos)`);
  }

  /** Copia <sku>.svg a la carpeta de subidas y devuelve su URL pública; si no existe, sigue sin imagen. */
  private async copySeedImage(sku: string): Promise<string | null> {
    const fileName = `${sku.toLowerCase()}.svg`;
    try {
      const uploadsDir = resolve(this.config.getOrThrow<string>('UPLOADS_DIR'));
      await mkdir(uploadsDir, { recursive: true });
      await copyFile(join(resolve(this.config.getOrThrow<string>('SEED_ASSETS_DIR')), fileName), join(uploadsDir, `seed-${fileName}`));
      return `${this.config.getOrThrow<string>('UPLOADS_PUBLIC_PATH')}/seed-${fileName}`;
    } catch {
      this.logger.warn(`No se encontró la imagen de ejemplo ${fileName}; el producto queda sin imagen`);
      return null;
    }
  }
}
