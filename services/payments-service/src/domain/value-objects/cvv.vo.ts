/**
 * PROPÓSITO: Value Object del código de seguridad (CVV): exactamente 3 dígitos. Solo se valida; su valor
 *   no se expone ni se guarda nunca (por eso esta clase no tiene getters).
 * CAPA: domain (Entities).
 * SE CONECTA CON: ProcessPayment.
 * LIBRERÍAS: ninguna.
 */

export class Cvv {
  private constructor() {}

  static isValid(raw: unknown): boolean {
    return typeof raw === 'string' && /^\d{3}$/.test(raw);
  }
}
