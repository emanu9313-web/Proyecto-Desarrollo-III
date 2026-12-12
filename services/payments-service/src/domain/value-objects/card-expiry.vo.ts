/**
 * PROPÓSITO: Value Object del vencimiento de la tarjeta: mes 1–12, año de 2 o 4 dígitos, y que no esté
 *   vencida (la tarjeta vale hasta el último día de ese mes). Se valida y se descarta: nunca se guarda.
 * CAPA: domain (Entities).
 * SE CONECTA CON: ProcessPayment, que le pasa la fecha actual del puerto Clock.
 * LIBRERÍAS: ninguna.
 */

export class CardExpiry {
  private constructor(
    readonly month: number,
    readonly year: number,
  ) {}

  static tryParse(month: unknown, year: unknown): CardExpiry | null {
    if (!Number.isInteger(month) || !Number.isInteger(year)) return null;
    const m = month as number;
    let y = year as number;
    if (m < 1 || m > 12) return null;
    if (y >= 0 && y <= 99) y += 2000; // año de 2 dígitos: 30 → 2030
    else if (y < 1000 || y > 9999) return null;
    return new CardExpiry(m, y);
  }

  /** Vencida si ya pasó el último instante del mes de vencimiento (hora UTC). */
  isExpiredAt(now: Date): boolean {
    const firstDayAfter = Date.UTC(this.year, this.month, 1); // mes siguiente (Date.UTC usa meses 0–11)
    return now.getTime() >= firstDayAfter;
  }
}
