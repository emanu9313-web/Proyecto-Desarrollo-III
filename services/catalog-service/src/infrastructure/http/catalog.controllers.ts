/**
 * PROPÓSITO: Adaptadores de entrada HTTP del catálogo. Solo traducen HTTP ↔ casos de uso:
 *   - ProductsController  → /catalog/products   (público vía Gateway, con JWT; escritura solo STAFF)
 *   - CategoriesController → /catalog/categories (público vía Gateway, con JWT; escritura solo STAFF)
 *   - InternalController  → /internal/*          (solo orders-service, con X-Internal-Key)
 *   - HealthController    → /health              (healthcheck de Docker)
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON:
 *  - api-gateway: reenvía /api/catalog/* a /catalog/* (Fase 8).
 *  - orders-service: llama /internal/* por la red de Docker, sin pasar por el Gateway.
 *  - Los casos de uso de application/use-cases, que reciben ya los datos validados.
 * LIBRERÍAS:
 *  - @nestjs/common: decoradores de rutas, guards y pipes.
 *  - @nestjs/platform-express: FileInterceptor (usa multer) para recibir la imagen en memoria.
 */
import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { ImageTooLargeError, UnsupportedImageTypeError } from '../../domain/errors/catalog.errors';
import { AdjustInventoryUseCase } from '../../application/use-cases/adjust-inventory.use-case';
import { CreateCategoryUseCase } from '../../application/use-cases/create-category.use-case';
import { CreateProductUseCase } from '../../application/use-cases/create-product.use-case';
import { DeactivateProductUseCase } from '../../application/use-cases/deactivate-product.use-case';
import { GetProductUseCase } from '../../application/use-cases/get-product.use-case';
import { GetProductsByIdsUseCase } from '../../application/use-cases/get-products-by-ids.use-case';
import { ListCategoriesUseCase } from '../../application/use-cases/list-categories.use-case';
import { ListProductsUseCase } from '../../application/use-cases/list-products.use-case';
import { ReleaseInventoryUseCase } from '../../application/use-cases/release-inventory.use-case';
import { ReserveInventoryUseCase } from '../../application/use-cases/reserve-inventory.use-case';
import { UpdateCategoryUseCase } from '../../application/use-cases/update-category.use-case';
import { UpdateProductUseCase } from '../../application/use-cases/update-product.use-case';
import { UploadProductImageUseCase } from '../../application/use-cases/upload-product-image.use-case';
import { AuthUser, CurrentUser, InternalKeyGuard, JwtAuthGuard, Roles, RolesGuard } from '../security/catalog.guards';
import { detectImageExtension } from '../storage/disk-image-storage';
import {
  AdjustInventoryDto, CategoryDto, CreateProductDto, ListProductsQueryDto, ProductIdsQueryDto, ReleaseInventoryDto,
  ReserveInventoryDto, UpdateCategoryDto, UpdateProductDto,
} from './dto/catalog.dto';

/** Archivo que entrega multer cuando se sube en memoria (solo usamos estos campos). */
interface UploadedImage {
  buffer: Buffer;
  size: number;
}

/** Tope absoluto que multer deja entrar; el límite real (MAX_IMAGE_MB) se revisa en el controlador. */
const HARD_UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024;

@Controller('catalog/products')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProductsController {
  constructor(
    private readonly listProducts: ListProductsUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly createProduct: CreateProductUseCase,
    private readonly updateProduct: UpdateProductUseCase,
    private readonly deactivateProduct: DeactivateProductUseCase,
    private readonly adjustInventory: AdjustInventoryUseCase,
    private readonly uploadImage: UploadProductImageUseCase,
    private readonly config: ConfigService,
  ) {}

  @Get()
  list(@Query() query: ListProductsQueryDto, @CurrentUser() user: AuthUser) {
    return this.listProducts.execute(query, user);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.getProduct.execute(id, user);
  }

  @Post()
  @Roles('STAFF')
  create(@Body() body: CreateProductDto) {
    return this.createProduct.execute(body);
  }

  @Put(':id')
  @Roles('STAFF')
  update(@Param('id') id: string, @Body() body: UpdateProductDto) {
    return this.updateProduct.execute(id, body);
  }

  @Delete(':id')
  @Roles('STAFF')
  @HttpCode(204)
  async deactivate(@Param('id') id: string) {
    await this.deactivateProduct.execute(id);
  }

  @Patch(':id/inventory')
  @Roles('STAFF')
  adjust(@Param('id') id: string, @Body() body: AdjustInventoryDto) {
    return this.adjustInventory.execute(id, body.delta);
  }

  // [BLOQUE] Subida de imagen. Los guards (JWT y STAFF) se ejecutan ANTES de recibir el archivo.
  // Se valida el tamaño (413) y el tipo REAL por su firma (415), sin confiar en el nombre (CA-C09).
  @Post(':id/images')
  @Roles('STAFF')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: HARD_UPLOAD_LIMIT_BYTES, files: 1 } }))
  upload(@Param('id') id: string, @UploadedFile() file?: UploadedImage) {
    if (!file) throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Falta el archivo en el campo "file"' });
    const maxMb = this.config.getOrThrow<number>('MAX_IMAGE_MB');
    if (file.size > maxMb * 1024 * 1024) throw new ImageTooLargeError(maxMb);
    const extension = detectImageExtension(file.buffer);
    if (!extension) throw new UnsupportedImageTypeError();
    return this.uploadImage.execute(id, { buffer: file.buffer, extension });
  }
}

@Controller('catalog/categories')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CategoriesController {
  constructor(
    private readonly listCategories: ListCategoriesUseCase,
    private readonly createCategory: CreateCategoryUseCase,
    private readonly updateCategory: UpdateCategoryUseCase,
  ) {}

  @Get()
  list() {
    return this.listCategories.execute();
  }

  @Post()
  @Roles('STAFF')
  create(@Body() body: CategoryDto) {
    return this.createCategory.execute(body);
  }

  @Put(':id')
  @Roles('STAFF')
  update(@Param('id') id: string, @Body() body: UpdateCategoryDto) {
    return this.updateCategory.execute(id, body);
  }
}

// CONEXIÓN: orders-service → catalog-service, solo por la red interna de Docker (catalog-service:3002).
// Autenticación: cabecera X-Internal-Key. El Gateway nunca enruta /internal/*. Si la clave falla → 403.
@Controller('internal')
@UseGuards(InternalKeyGuard)
export class InternalController {
  constructor(
    private readonly getProductsByIds: GetProductsByIdsUseCase,
    private readonly reserveInventory: ReserveInventoryUseCase,
    private readonly releaseInventory: ReleaseInventoryUseCase,
  ) {}

  @Get('products')
  products(@Query() query: ProductIdsQueryDto) {
    return this.getProductsByIds.execute(query.ids.split(','));
  }

  @Post('inventory/reserve')
  @HttpCode(200)
  reserve(@Body() body: ReserveInventoryDto) {
    return this.reserveInventory.execute(body.reservationId, body.items);
  }

  @Post('inventory/release')
  @HttpCode(200)
  release(@Body() body: ReleaseInventoryDto) {
    return this.releaseInventory.execute(body.reservationId);
  }
}

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
