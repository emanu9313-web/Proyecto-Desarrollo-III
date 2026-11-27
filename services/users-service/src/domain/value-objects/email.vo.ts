/**
 * CAPA DE DOMINIO — Value Object "Email institucional".
 *
 * Garantiza una regla de negocio central del proyecto: solo pueden entrar
 * personas con correo @correounivalle.edu.co. Es imposible crear un Email que
 * no cumpla la regla, así que cualquier parte del código que reciba un Email
 * puede confiar en que ya es válido y está normalizado.
 */
import { InvalidEmailDomainError } from '../errors/auth.errors';

// Usuario válido (letras, números y . _ % + -) seguido exactamente de @correounivalle.edu.co
const INSTITUTIONAL_EMAIL = /^[a-z0-9._%+-]+@correounivalle\.edu\.co$/;

export class Email {
  private constructor(readonly value: string) {}

  /** Normaliza (quita espacios, pasa a minúsculas) y valida. Lanza InvalidEmailDomainError si no es institucional. */
  static create(input: string): Email {
    const normalized = input.trim().toLowerCase();
    if (!INSTITUTIONAL_EMAIL.test(normalized)) {
      throw new InvalidEmailDomainError();
    }
    return new Email(normalized);
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
