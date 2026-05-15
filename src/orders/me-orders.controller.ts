import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/**
 * Контроллер заказов конкретного пользователя — для личного кабинета.
 * Не пересекается с админским OrdersController, поэтому пусть живёт отдельно.
 */
@ApiTags('orders')
@ApiBearerAuth('jwt')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('orders/me')
export class MeOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'История заказов текущего пользователя' })
  list(
    @CurrentUser('id') userId: number,
    @CurrentUser('email') email: string,
  ) {
    return this.orders.findMine(userId, email);
  }

  @Post(':id/repeat')
  @ApiOperation({
    summary: 'Повторить заказ — позиции добавляются в корзину',
    description:
      'Устанавливает cookie cartToken и возвращает обновлённую корзину.',
  })
  async repeat(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('id') userId: number,
    @CurrentUser('email') email: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.orders.repeatOrder(id, userId, email);
    res.cookie('cartToken', result.cartToken, {
      httpOnly: false,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
    return result;
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Отменить свой заказ',
    description:
      'Отмена допускается только пока заказ не уехал готовиться (PENDING или PAID). Только пользователь может ставить статус CANCELLED.',
  })
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('id') userId: number,
    @CurrentUser('email') email: string,
  ) {
    return this.orders.userCancel(id, userId, email);
  }
}
