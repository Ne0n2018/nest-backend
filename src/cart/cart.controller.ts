import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { CartService } from './cart.service';
import { CreateCartItemDto } from './dto/create-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

const CART_COOKIE = 'cartToken';

@ApiTags('cart')
@ApiCookieAuth('cartToken')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({
    summary: 'Получить корзину по cookie cartToken (пустую, если нет токена)',
  })
  get(@Req() req: Request) {
    const token = req.cookies?.[CART_COOKIE];
    return this.cart.getCart(token);
  }

  @Post()
  @ApiOperation({
    summary: 'Добавить товар в корзину',
    description:
      'Если cookie cartToken отсутствует — создаёт новую корзину и ставит cookie.',
  })
  async add(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() dto: CreateCartItemDto,
  ) {
    const token = req.cookies?.[CART_COOKIE];
    const { cart, token: newToken } = await this.cart.addItem(token, dto);

    res.cookie(CART_COOKIE, newToken, {
      httpOnly: false,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
    return cart;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Изменить количество позиции в корзине' })
  update(
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCartItemDto,
  ) {
    const token = req.cookies?.[CART_COOKIE];
    return this.cart.updateItem(id, token, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Удалить позицию из корзины' })
  remove(@Req() req: Request, @Param('id', ParseIntPipe) id: number) {
    const token = req.cookies?.[CART_COOKIE];
    return this.cart.removeItem(id, token);
  }
}
