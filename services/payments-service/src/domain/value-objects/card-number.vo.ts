/**
 * PROPÓSITO: Value Object del número de tarjeta. Quita espacios y guiones, exige 13 a 19 dígitos, valida
 *   el algoritmo de Luhn y acepta solo VISA (empieza en 4) y MASTERCARD (51–55 o 2221–2720).
 *   Expone brand y last4. El número completo vive SOLO en memoria: nunca se persiste ni se registra,
 *   y toString/toJSON devuelven la versión enmascarada por si alguien lo imprime por error.
 * CAPA: domain (Entities).
 * SE CONECTA CON: ProcessPayment (validación) y la pasarela simulada (compara con las tarjetas de prueba).
 * LIBRERÍAS: ninguna.
 */

export type CardBrand = 'VISA' | 'MASTERCARD';

export class CardNumber {
  private constructor(
    private readonly digits: string,
    readonly brand: CardBrand,
  ) {}

  /** Devuelve null si el número no es válido (quien llama decide qué error reportar). */
  static tryParse(raw: unknown): CardNumber | null {
    if (typeof raw !== 'string') return null;
    const digits = raw.replace(/[\s-]/g, '');
    if (!/^\d{13,19}$/.test(digits) || !CardNumber.passesLuhn(digits)) return null;
    const brand = CardNumber.detectBrand(digits);
    return brand ? new CardNumber(digits, brand) : null;
  }

  get last4(): string {
    return this.digits.slice(-4);
  }

  /** Número normalizado, solo para entregarlo en memoria a la pasarela. Nunca se guarda. */
  reveal(): string {
    return this.digits;
  }

  toString(): string {
    return `${this.brand} •••• ${this.last4}`;
  }

  toJSON(): string {
    return this.toString();
  }

  // [BLOQUE] Algoritmo de Luhn: duplica cada segundo dígito desde la derecha y la suma debe ser múltiplo de 10.
  private static passesLuhn(digits: string): boolean {
    let sum = 0;
    for (let i = 0; i < digits.length; i += 1) {
      let n = Number(digits[digits.length - 1 - i]);
      if (i % 2 === 1) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
    }
    return sum % 10 === 0;
  }

  private static detectBrand(digits: string): CardBrand | null {
    if (digits.startsWith('4')) return 'VISA';
    const two = Number(digits.slice(0, 2));
    const four = Number(digits.slice(0, 4));
    if ((two >= 51 && two <= 55) || (four >= 2221 && four <= 2720)) return 'MASTERCARD';
    return null;
  }
}
