import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';

import { PrismaService } from '@/prisma/prisma.service';

/**
 * Цепочка статусов админа, по которой он может двигать заказ "вперёд".
 * Шаг назад запрещён, отмена админу запрещена (отменяет только пользователь).
 */
const ADMIN_FLOW: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.DELIVERING,
  OrderStatus.DELIVERED,
];

/**
 * Возвращает следующий статус по цепочке ADMIN_FLOW. Null — если двигаться некуда.
 */
export function nextAdminStatus(current: OrderStatus): OrderStatus | null {
  const idx = ADMIN_FLOW.indexOf(current);
  if (idx === -1) return null;
  return ADMIN_FLOW[idx + 1] ?? null;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(opts: {
    page?: number;
    take?: number;
    status?: OrderStatus;
    query?: string;
  }) {
    const page = opts.page ?? 1;
    const take = opts.take ?? 20;
    const skip = (page - 1) * take;

    const where: Prisma.OrderWhereInput = {
      status: opts.status,
      ...(opts.query
        ? {
            OR: [
              { email: { contains: opts.query, mode: 'insensitive' } },
              { fullName: { contains: opts.query, mode: 'insensitive' } },
              { phone: { contains: opts.query, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          status: true,
          totalAmount: true,
          fullName: true,
          email: true,
          phone: true,
          address: true,
          comment: true,
          paymentId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, total, page, take };
  }

  async findOne(id: number) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException('Заказ не найден');
    // items хранятся как строка JSON — распарсим
    let parsedItems: unknown = null;
    if (typeof order.items === 'string') {
      try {
        parsedItems = JSON.parse(order.items);
      } catch {
        parsedItems = order.items;
      }
    } else {
      parsedItems = order.items;
    }
    return { ...order, items: parsedItems };
  }

  /**
   * Админский апгрейд статуса: PAID → PREPARING → DELIVERING → DELIVERED.
   * Запрещено: менять статус неоплаченного заказа, шагать назад, ставить CANCELLED.
   */
  async adminAdvanceStatus(id: number) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException('Заказ не найден');

    if (order.status === OrderStatus.PENDING) {
      throw new BadRequestException(
        'Можно менять статус только после оплаты заказа',
      );
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Заказ уже отменён');
    }

    const next = nextAdminStatus(order.status);
    if (!next) {
      throw new BadRequestException(
        `Заказ уже в финальном статусе (${order.status})`,
      );
    }

    return this.prisma.order.update({
      where: { id },
      data: { status: next },
    });
  }

  /**
   * Пользовательская отмена. Допустима только пока заказ не уехал готовиться,
   * т.е. в статусах PENDING или PAID.
   */
  async userCancel(orderId: number, userId: number, email: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        OR: [{ userId }, { email }],
      },
    });
    if (!order) throw new NotFoundException('Заказ не найден');

    if (
      order.status !== OrderStatus.PENDING &&
      order.status !== OrderStatus.PAID
    ) {
      throw new ForbiddenException(
        'Заказ уже готовится — отменить нельзя, свяжитесь с поддержкой',
      );
    }
    // @ts-ignore
    if (order.status === OrderStatus.CANCELLED) {

      throw new BadRequestException('Заказ уже отменён');
    }

    return this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.CANCELLED },
    });
  }

  /**
   * Список заказов конкретного пользователя — для личного кабинета.
   * Заказы сопоставляются по userId и/или по email — на случай, если пользователь
   * оформлял заказы не залогиненным, но с тем же email.
   */
  async findMine(userId: number, email: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        OR: [{ userId }, { email }],
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => {
      let parsedItems: unknown = null;
      if (typeof order.items === 'string') {
        try {
          parsedItems = JSON.parse(order.items);
        } catch {
          parsedItems = order.items;
        }
      } else {
        parsedItems = order.items;
      }
      return { ...order, items: parsedItems };
    });
  }

  /**
   * "Повторить заказ": берёт позиции из старого заказа и кладёт их в текущую корзину
   * пользователя. Возвращает обновлённую корзину.
   */
  async repeatOrder(orderId: number, userId: number, email: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        OR: [{ userId }, { email }],
      },
    });
    if (!order) throw new NotFoundException('Заказ не найден');

    let parsed: Array<{
      productItemId: number;
      quantity: number;
      ingredients?: Array<{ id: number }>;
    }>;
    try {
      parsed =
        typeof order.items === 'string'
          ? JSON.parse(order.items)
          : (order.items as unknown as typeof parsed);
    } catch {
      parsed = [];
    }

    // ищем существующую корзину пользователя — сначала по userId, потом по token
    let cart = await this.prisma.cart.findFirst({
      where: { OR: [{ userId }, { token: order.token }] },
    });
    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId, token: order.token },
      });
    }

    // проверяем, что варианты ещё существуют — пропускаем удалённые
    for (const it of parsed) {
      const exists = await this.prisma.productItem.findUnique({
        where: { id: it.productItemId },
      });
      if (!exists) continue;

      const ingredientIds = (it.ingredients ?? []).map((i) => i.id);
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productItemId: it.productItemId,
          quantity: it.quantity ?? 1,
          ingredients: {
            connect: ingredientIds.map((id) => ({ id })),
          },
        },
      });
    }

    // пересчитываем сумму
    const updated = await this.prisma.cart.findUnique({
      where: { id: cart.id },
      include: {
        items: {
          include: { productItem: true, ingredients: true },
        },
      },
    });
    const totalAmount =
      updated?.items.reduce((acc, item) => {
        const ingPrice = item.ingredients.reduce(
          (s, ing) => s + ing.price,
          0,
        );
        return acc + (ingPrice + item.productItem.price) * item.quantity;
      }, 0) ?? 0;

    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { totalAmount },
    });

    return { ok: true, cartToken: cart.token };
  }

  // Сводка для дашборда админки
  async summary() {
    const inProgressStatuses: OrderStatus[] = [
      OrderStatus.PAID,
      OrderStatus.PREPARING,
      OrderStatus.DELIVERING,
    ];

    const [total, pending, inProgress, delivered, cancelled, revenueAgg] =
      await Promise.all([
        this.prisma.order.count(),
        this.prisma.order.count({ where: { status: OrderStatus.PENDING } }),
        this.prisma.order.count({
          where: { status: { in: inProgressStatuses } },
        }),
        this.prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
        this.prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
        this.prisma.order.aggregate({
          where: {
            status: { in: [...inProgressStatuses, OrderStatus.DELIVERED] },
          },
          _sum: { totalAmount: true },
        }),
      ]);

    return {
      total,
      pending,
      inProgress,
      delivered,
      cancelled,
      revenue: revenueAgg._sum.totalAmount ?? 0,
    };
  }
}
