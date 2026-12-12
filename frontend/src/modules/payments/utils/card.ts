/**
 * PROPÓSITO: Utilidades de tarjeta en el cliente (validación previa; el backend valida de nuevo):
 *   Luhn, marca por prefijo, formato en grupos de 4 y vencimiento MM/AA.
 * CAPA: frontend · módulo payments · utilidades puras.
 * SE CONECTA CON: PaymentPage.
 * LIBRERÍAS: ninguna.
 */
export const onlyDigits = (value: string) => value.replace(/\D/g, '');

export function luhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

export function cardBrand(digits: string): 'VISA' | 'MASTERCARD' | null {
  if (digits.startsWith('4')) return 'VISA';
  const two = Number(digits.slice(0, 2));
  const four = Number(digits.slice(0, 4));
  if ((two >= 51 && two <= 55) || (four >= 2221 && four <= 2720)) return 'MASTERCARD';
  return null;
}

export const groupCard = (value: string) => onlyDigits(value).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');

/** "1230" o "12/30" → { month: 12, year: 2030 } o null si no es válido o ya venció. */
export function parseExpiry(value: string, now = new Date()): { month: number; year: number } | null {
  const digits = onlyDigits(value);
  if (digits.length !== 4) return null;
  const month = Number(digits.slice(0, 2));
  const year = 2000 + Number(digits.slice(2));
  if (month < 1 || month > 12) return null;
  const endOfMonth = new Date(year, month, 1);
  return endOfMonth > now ? { month, year } : null;
}
