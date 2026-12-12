/**
 * PROPÓSITO: DTO de entrada de POST /payments. ValidationPipe revisa la FORMA (tipos y campos permitidos):
 *   un campo extra como amount → 400 (CA-P08). Las reglas de negocio de la tarjeta (Luhn, marca,
 *   vencimiento, CVV) las valida el dominio en ProcessPayment, que devuelve códigos claros por campo.
 *   Este DTO nunca se registra en logs ni se devuelve en errores.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: payments.controller.ts.
 * LIBRERÍAS:
 *  - class-validator: reglas de forma.
 *  - class-transformer: convierte los objetos anidados (card, pse) en clases validables.
 */
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

export class CardDto {
  @IsString() @IsNotEmpty() @MaxLength(80) holderName!: string;
  @IsString() @MaxLength(30) number!: string;
  @IsInt() expMonth!: number;
  @IsInt() expYear!: number;
  @IsString() @MaxLength(4) cvv!: string;
}

export class PseDto {
  @IsString() @IsNotEmpty() bankCode!: string;
}

export class ProcessPaymentDto {
  @IsString() @IsNotEmpty() orderId!: string;
  @IsString() method!: string;
  @IsOptional() @ValidateNested() @Type(() => CardDto) card?: CardDto;
  @IsOptional() @ValidateNested() @Type(() => PseDto) pse?: PseDto;
}
