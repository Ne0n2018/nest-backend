import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { EmailService } from '../email/email.service';
import { MetricsService } from '../metrics/metrics.service';
import { PayOrderTemplate } from '../email/templates/pay-order.template';
import {
  OrderSuccessTemplate,
  CartItemDTO,
} from '../email/templates/order-success.template';
import { CheckoutDto } from './dto/checkout.dto';
import type { PaymentCallbackData } from '../../types/bepaid';

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly email: EmailService,
    private readonly metrics: MetricsService,
  ) {}

  async createOrder(cartToken: string | undefined, dto: CheckoutDto) {
    if (!cartToken) {
      throw new BadRequestException('Cart token not found');
    }

    const userCart = await this.prisma.cart.findFirst({
      where: { token: cartToken },
      include: {
        user: true,
        items: {
          include: {
            ingredients: true,
            productItem: { include: { product: true } },
          },
        },
      },
    });

    if (!userCart) {
      throw new NotFoundException('Cart not found');
    }

    if (userCart.totalAmount === 0) {
      throw new BadRequestException('Cart is empty');
    }

    const order = await this.prisma.order.create({
      data: {
        fullName: `${dto.firstName} ${dto.lastName}`,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
        comment: dto.comment,
        totalAmount: userCart.totalAmount,
        status: OrderStatus.PENDING,
        items: JSON.stringify(userCart.items),
        token: cartToken,
        userId: userCart.userId ?? undefined,
      },
    });

    // Фиксируем заказ каждого товара для метрик популярности
    // и инкрементируем persistent-счётчик для сортировки "по популярности".
    for (const item of userCart.items) {
      const product = item.productItem.product;
      this.metrics.trackProductOrder(product.id, product.name, item.quantity);
      await this.prisma.product.update({
        where: { id: product.id },
        data: { orderCount: { increment: item.quantity } },
      });
    }

    await this.prisma.cart.update({
      where: { id: userCart.id },
      data: { totalAmount: 0 },
    });

    await this.prisma.cartItem.deleteMany({
      where: { cartId: userCart.id },
    });

    const paymentData = await this.payments.createPayment({
      description: `Оплата заказа #${order.id}`,
      orderId: order.id,
      amount: order.totalAmount,
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
    });

    if (!paymentData) {
      throw new BadRequestException('Payment data not found');
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: { paymentId: paymentData.id },
    });

    const paymentUrl = paymentData.confirmation.confirmation_url;

    await this.email.send(
      dto.email,
      `Next Pizza / оплатите заказ # ${order.id}`,
      PayOrderTemplate({
        orderId: order.id,
        totalAmount: order.totalAmount,
        paymentUrl,
      }),
    );

    return { orderId: order.id, paymentUrl };
  }

  async handleCallback(body: PaymentCallbackData) {
    const order = await this.prisma.order.findFirst({
      where: { id: Number(body.transaction.tracking_id) },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const isSucceeded = body.transaction.status === 'successful';

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: isSucceeded ? OrderStatus.PAID : OrderStatus.CANCELLED,
      },
    });

    if (isSucceeded) {
      const items = JSON.parse(order.items as string) as CartItemDTO[];
      await this.email.send(
        order.email,
        'Next pizza / ваш заказ успешно оформлен',
        OrderSuccessTemplate({ orderId: order.id, items }),
      );
    }

    return { ok: true };
  }
}
