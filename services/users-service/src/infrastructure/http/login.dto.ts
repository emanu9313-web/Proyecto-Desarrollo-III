/**
 * INFRAESTRUCTURA — DTO (Data Transfer Object) del login.
 *
 * Define la forma exacta que debe tener el cuerpo de POST /auth/login.
 * ValidationPipe lo valida automáticamente antes de llegar al controlador.
 */
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  // Antes de validar, quita espacios y pasa el correo a minúsculas.
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsString()
  @Matches(/^[a-z0-9._%+-]+@correounivalle\.edu\.co$/)
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128) // evita contraseñas gigantes que harían lento a bcrypt
  password!: string;
}
