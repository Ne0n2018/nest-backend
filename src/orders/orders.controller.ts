import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

@ApiTags('orders')
@ApiBearerAuth('jwt')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'Список заказов (только админ)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'take', required: false, example: 20 })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: OrderStatus,
  })
  @ApiQuery({ name: 'query', required: false, example: 'ivan@' })
  findAll(
    @Query('page') page?: string,
    @Query('take') take?: string,
    @Query('status') status?: OrderStatus,
    @Query('query') query?: string,
  ) {
    return this.orders.findAll({
      page: Number(page) || 1,
      take: Number(take) || 20,
      status,
      query,
    });
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Агрегированная сводка (всего / pending / succeeded / cancelled / revenue)',
  })
  summary() {
    return this.orders.summary();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить заказ по ID (с позициями)' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.orders.findOne(id);
  }

  @Patch(':id/advance')
  @ApiOperation({
    summary: 'Передвинуть статус заказа на следующий шаг',
    description:
      'Допустимая цепочка: PAID → PREPARING → DELIVERING → DELIVERED. ' +
      'Менять статус неоплаченного заказа, шагать назад или ставить CANCELLED админ не может.',
  })
  advance(@Param('id', ParseIntPipe) id: number) {
    return this.orders.adminAdvanceStatus(id);
  }
}
