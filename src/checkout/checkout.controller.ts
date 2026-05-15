import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiExcludeEndpoint,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';

import { CheckoutService } from './checkout.service';
import { CheckoutDto } from './dto/checkout.dto';
import type { PaymentCallbackData } from '../../types/bepaid';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiCookieAuth('cartToken')
  @ApiOperation({
    summary: 'Создать заказ из текущей корзины',
    description:
      'Очищает корзину, создаёт платёж в BePaid, шлёт письмо и возвращает paymentUrl для редиректа.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        orderId: 42,
        paymentUrl: 'https://checkout.bepaid.by/v2/widget?token=...',
      },
    },
  })
  create(@Req() req: Request, @Body() dto: CheckoutDto) {
    const token = req.cookies?.cartToken;
    return this.checkout.createOrder(token, dto);
  }

  // Внутренний webhook от BePaid — в публичной доке не нужен
  @Post('callback')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  callback(@Body() body: PaymentCallbackData) {
    return this.checkout.handleCallback(body);
  }
}
