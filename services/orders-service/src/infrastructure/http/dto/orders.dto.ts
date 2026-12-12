/**
 * PROPÓSITO: DTOs de entrada HTTP de pedidos. ValidationPipe los revisa antes de llegar al controlador:
 *   cantidades no enteras, en 0 o negativas → 400 (CA-O05); campos no permitidos (por ejemplo un userId
 *   o un precio enviados por el cliente) → 400.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: orders.controllers.ts.
 * LIBRERÍAS:
 *  - class-validator: reglas de validación.
 *  - class-transformer: convierte la query (texto) a número.
 */
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class AddItemDto {
  @IsString() @IsNotEmpty() productId!: string;
  @IsInt() @Min(1) @Max(10) quantity!: number;
}

export class UpdateItemDto {
  @IsInt() @Min(1) @Max(10) quantity!: number;
}

export class CheckoutDto {
  @IsIn(['PICKUP_ON_CAMPUS'], { message: 'deliveryMethod debe ser PICKUP_ON_CAMPUS' }) deliveryMethod!: 'PICKUP_ON_CAMPUS';
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class PageQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
}

export class MarkPaidDto {
  @IsString() @IsNotEmpty() paymentId!: string;
  @IsString() @IsNotEmpty() paymentReference!: string;
}
