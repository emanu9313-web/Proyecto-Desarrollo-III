/**
 * PROPÓSITO: Valida el cuerpo del login con class-validator.
 * CAPA: Interface Adapters
 * SE CONECTA CON: Lo usa AuthController.
 * LIBRERÍAS: class-transformer: Convierte el JSON recibido en instancias de DTO (tipos numéricos, etc.);
 *   class-validator: Valida los DTO con decoradores (@IsString, @Min…) y responde 400 si algo no cumple.
 */
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsString()
  @Matches(/^[a-z0-9._%+-]+@correounivalle\.edu\.co$/)
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
