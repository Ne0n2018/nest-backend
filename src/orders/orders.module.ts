import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { MeOrdersController } from './me-orders.controller';
import { OrdersService } from './orders.service';

@Module({
  controllers: [MeOrdersController, OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
