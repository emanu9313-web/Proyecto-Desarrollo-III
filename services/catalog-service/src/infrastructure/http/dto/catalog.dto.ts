/**
 * PROPÓSITO: DTOs de entrada HTTP del catálogo: la forma exacta que deben tener el cuerpo y la query de
 *   cada petición. ValidationPipe los revisa antes de llegar al controlador y responde 400 con detalle
 *   si algo no cumple o si llegan campos no permitidos (CA-C05).
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: products.controller, categories.controller e internal.controller.
 * LIBRERÍAS:
 *  - class-validator: reglas (@IsInt, @Length, @IsIn…).
 *  - class-transformer: convierte texto de la query a número o booleano (@Type, @Transform).
 */
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Length, Max, MaxLength, Min, NotEquals, ValidateNested,
} from 'class-validator';

export class CreateProductDto {
  @IsString() @Length(3, 30) sku!: string;
  @IsString() @Length(3, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsInt({ message: 'price debe ser un número entero (COP)' }) @Min(1) price!: number;
  @IsString() @IsNotEmpty() categoryId!: string;
  @IsOptional() @IsInt() @Min(0) stock?: number;
}

export class UpdateProductDto {
  @IsOptional() @IsString() @Length(3, 30) sku?: string;
  @IsOptional() @IsString() @Length(3, 120) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsInt({ message: 'price debe ser un número entero (COP)' }) @Min(1) price?: number;
  @IsOptional() @IsString() @IsNotEmpty() categoryId?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class AdjustInventoryDto {
  @IsInt() @NotEquals(0) delta!: number;
}

export class ListProductsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
  @IsOptional() @IsString() @MaxLength(100) query?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPrice?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPrice?: number;
  @IsOptional() @IsIn(['price_asc', 'price_desc', 'newest']) sort?: 'price_asc' | 'price_desc' | 'newest';
  // En la URL llega como texto: "true" → true.
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() includeInactive?: boolean;
}

export class CategoryDto {
  @IsString() @Length(2, 60) name!: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
}

export class UpdateCategoryDto {
  @IsOptional() @IsString() @Length(2, 60) name?: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
}

export class ReservationItemDto {
  @IsString() @IsNotEmpty() productId!: string;
  @IsInt() @Min(1) quantity!: number;
}

export class ReserveInventoryDto {
  @IsString() @IsNotEmpty() reservationId!: string;
  @ValidateNested({ each: true }) @Type(() => ReservationItemDto) @ArrayMinSize(1) items!: ReservationItemDto[];
}

export class ReleaseInventoryDto {
  @IsString() @IsNotEmpty() reservationId!: string;
}

export class ProductIdsQueryDto {
  @IsString() @MaxLength(5000) ids!: string;
}
