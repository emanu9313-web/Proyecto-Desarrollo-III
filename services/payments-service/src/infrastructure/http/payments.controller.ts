/**
 * PROPÓSITO: Adaptador de entrada HTTP de pagos. Solo traduce HTTP ↔ casos de uso. El usuario SIEMPRE sale
 *   del token (@CurrentUser().sub). El body de POST /payments nunca se registra.
 *   Rutas fijas (methods, order/:orderId) declaradas ANTES que :id.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: api-gateway, que reenvía /api/payments/* a /payments/* (Fase 8), y los casos de uso.
 * LIBRERÍAS:
 *  - @nestjs/common: decoradores de rutas, guards y códigos HTTP.
 */
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { GetPaymentMethodsUseCase } from '../../application/use-cases/get-payment-methods.use-case';
import { GetPaymentUseCase } from '../../application/use-cases/get-payment.use-case';
import { ListPaymentsByOrderUseCase } from '../../application/use-cases/list-payments-by-order.use-case';
import { ProcessPaymentUseCase } from '../../application/use-cases/process-payment.use-case';
import { AuthUser, CurrentUser, JwtAuthGuard, PaymentRateLimitGuard } from '../security/payments.guards';
import { ProcessPaymentDto } from './dto/payments.dto';

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(
    private readonly processPayment: ProcessPaymentUseCase,
    private readonly getPayment: GetPaymentUseCase,
    private readonly listByOrder: ListPaymentsByOrderUseCase,
    private readonly getMethods: GetPaymentMethodsUseCase,
  ) {}

  // 201 Created con el pago aprobado. Máximo 10 intentos por minuto por IP (CA-P14).
  @Post()
  @UseGuards(PaymentRateLimitGuard)
  pay(@CurrentUser() user: AuthUser, @Body() body: ProcessPaymentDto) {
    return this.processPayment.execute(user.sub, body);
  }

  @Get('methods')
  methods() {
    return this.getMethods.execute();
  }

  @Get('order/:orderId')
  byOrder(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return this.listByOrder.execute(user.sub, orderId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.getPayment.execute(user.sub, id);
  }
}

@Controller()
export class HealthController {
  // RF-P09: Docker Compose y el Gateway consultan esta ruta para saber si el servicio vive.
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
