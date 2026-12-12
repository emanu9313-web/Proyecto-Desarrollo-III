/**
 * PROPÓSITO: Adaptadores de entrada HTTP de pedidos. Solo traducen HTTP ↔ casos de uso:
 *   - CartController     → /orders/cart       (público vía Gateway, con JWT)
 *   - OrdersController   → /orders            (público vía Gateway, con JWT)
 *   - InternalController → /internal/orders   (solo payments-service, con X-Internal-Key)
 *   - HealthController   → /health
 *   El usuario SIEMPRE sale del token (@CurrentUser().sub), nunca del body ni de la URL (CA-O06).
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON:
 *  - api-gateway: reenvía /api/orders/* a /orders/* (Fase 8).
 *  - payments-service: llama /internal/orders/* por la red de Docker, sin pasar por el Gateway.
 * LIBRERÍAS:
 *  - @nestjs/common: decoradores de rutas, guards y códigos HTTP.
 */
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AddItemToCartUseCase } from '../../application/use-cases/add-item-to-cart.use-case';
import { CancelOrderUseCase } from '../../application/use-cases/cancel-order.use-case';
import { CheckoutUseCase } from '../../application/use-cases/checkout.use-case';
import { ClearCartUseCase } from '../../application/use-cases/clear-cart.use-case';
import { GetCartUseCase } from '../../application/use-cases/get-cart.use-case';
import { GetOrderForPaymentUseCase } from '../../application/use-cases/get-order-for-payment.use-case';
import { GetOrderUseCase } from '../../application/use-cases/get-order.use-case';
import { ListOrdersUseCase } from '../../application/use-cases/list-orders.use-case';
import { MarkOrderPaidUseCase } from '../../application/use-cases/mark-order-paid.use-case';
import { RemoveCartItemUseCase } from '../../application/use-cases/remove-cart-item.use-case';
import { UpdateCartItemUseCase } from '../../application/use-cases/update-cart-item.use-case';
import { AuthUser, CurrentUser, InternalKeyGuard, JwtAuthGuard } from '../security/orders.guards';
import { AddItemDto, CheckoutDto, MarkPaidDto, PageQueryDto, UpdateItemDto } from './dto/orders.dto';

// Se registra ANTES que OrdersController para que /orders/cart no lo capture la ruta /orders/:id.
@Controller('orders/cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(
    private readonly getCart: GetCartUseCase,
    private readonly addItem: AddItemToCartUseCase,
    private readonly updateItem: UpdateCartItemUseCase,
    private readonly removeItem: RemoveCartItemUseCase,
    private readonly clearCart: ClearCartUseCase,
  ) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.getCart.execute(user.sub);
  }

  @Post('items')
  @HttpCode(200)
  add(@CurrentUser() user: AuthUser, @Body() body: AddItemDto) {
    return this.addItem.execute(user.sub, body.productId, body.quantity);
  }

  @Patch('items/:productId')
  update(@CurrentUser() user: AuthUser, @Param('productId') productId: string, @Body() body: UpdateItemDto) {
    return this.updateItem.execute(user.sub, productId, body.quantity);
  }

  @Delete('items/:productId')
  remove(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    return this.removeItem.execute(user.sub, productId);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser) {
    return this.clearCart.execute(user.sub);
  }
}

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(
    private readonly checkout: CheckoutUseCase,
    private readonly listOrders: ListOrdersUseCase,
    private readonly getOrder: GetOrderUseCase,
    private readonly cancelOrder: CancelOrderUseCase,
  ) {}

  // Las rutas fijas (checkout) van antes que las que tienen :id.
  @Post('checkout')
  placeOrder(@CurrentUser() user: AuthUser, @Body() body: CheckoutDto) {
    return this.checkout.execute(user.sub, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: PageQueryDto) {
    return this.listOrders.execute(user.sub, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.getOrder.execute(user.sub, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cancelOrder.execute(user.sub, id);
  }
}

// CONEXIÓN: payments-service → orders-service, solo red interna de Docker (orders-service:3003).
// Autenticación: X-Internal-Key. El Gateway nunca enruta /internal/*. No existe endpoint público para PAID.
@Controller('internal/orders')
@UseGuards(InternalKeyGuard)
export class InternalController {
  constructor(
    private readonly getForPayment: GetOrderForPaymentUseCase,
    private readonly markPaid: MarkOrderPaidUseCase,
  ) {}

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getForPayment.execute(id);
  }

  @Post(':id/mark-paid')
  @HttpCode(200)
  paid(@Param('id') id: string, @Body() body: MarkPaidDto) {
    return this.markPaid.execute(id, body.paymentId, body.paymentReference);
  }
}

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
