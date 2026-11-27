/**
 * INFRAESTRUCTURA — Adaptador del puerto PasswordHasher con bcrypt.
 *
 * bcrypt cifra la contraseña de forma irreversible y con "sal" aleatoria.
 * BCRYPT_ROUNDS (por defecto 12) controla cuánto cuesta calcular cada hash:
 * más rondas = más seguro frente a ataques de fuerza bruta, pero más lento.
 */
import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PasswordHasher } from '../../application/ports/auth.ports';

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher {
  private readonly rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
