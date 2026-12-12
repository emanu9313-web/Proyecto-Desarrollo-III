/**
 * PROPÓSITO: Filtro global que convierte cualquier error en { statusCode, code, message, details? }.
 *   Traduce los errores de dominio de pagos a su código HTTP (402, 404, 409, 503…).
 *   NUNCA devuelve ni registra el body recibido (podría tener datos de tarjeta, CA-P15).
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: payments.errors.ts, ValidationPipe y los guards. Se registra en configure-app.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: ExceptionFilter, HttpException y Logger (que en la app es el SafeLogger).
 */
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { PaymentsError } from '../../domain/errors/payments.errors';

/** Código de negocio → estado HTTP (spec 06-payments-service, sección Dominio). */
const STATUS_BY_CODE: Record<string, number> = {
  VALIDATION_ERROR: 400,
  PAYMENT_DECLINED: 402,
  ORDER_NOT_FOUND: 404,
  PAYMENT_NOT_FOUND: 404,
  ORDER_ALREADY_PAID: 409,
  ORDER_NOT_PAYABLE: 409,
  INVALID_PAYMENT_STATE: 409,
  PAYMENT_GATEWAY_ERROR: 503,
  ORDERS_UNAVAILABLE: 503,
};

const CODE_BY_STATUS: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'TOO_MANY_REQUESTS',
};

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('PaymentsErrors');

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    // [BLOQUE] Errores de negocio: su código decide el estado HTTP.
    if (exception instanceof PaymentsError) {
      const statusCode = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
      return response.status(statusCode).json({
        statusCode,
        code: exception.code,
        message: exception.message,
        ...(exception.details !== undefined ? { details: exception.details } : {}),
      });
    }

    // [BLOQUE] Errores HTTP de NestJS (validación, guards, ruta inexistente, límite de peticiones…).
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const fromBody = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
      const hasOwnCode = typeof fromBody.code === 'string';
      return response.status(statusCode).json({
        statusCode,
        code: hasOwnCode ? fromBody.code : CODE_BY_STATUS[statusCode] ?? 'HTTP_ERROR',
        message: hasOwnCode && typeof fromBody.message === 'string' ? fromBody.message : defaultMessage(statusCode),
        ...(Array.isArray(fromBody.details) ? { details: fromBody.details } : {}),
      });
    }

    // [BLOQUE] Error inesperado: 500 genérico. Solo se registra el mensaje, y el SafeLogger lo enmascara.
    this.logger.error((exception as Error)?.message ?? 'Error desconocido');
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno. Intenta de nuevo',
    });
  }
}

function defaultMessage(status: number): string {
  switch (status) {
    case 401: return 'Debes iniciar sesión';
    case 403: return 'No tienes permiso para esta acción';
    case 404: return 'Recurso no encontrado';
    case 429: return 'Demasiados intentos de pago. Espera un minuto e intenta de nuevo';
    default: return 'La solicitud no es válida';
  }
}
