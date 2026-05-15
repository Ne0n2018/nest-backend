import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCartItemDto } from './dto/create-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

const cartInclude = {
  items: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      productItem: { include: { product: true } },
      ingredients: true,
    },
  },
};

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(token?: string) {
    if (!token) {
      return { totalAmount: 0, items: [] };
    }
    return this.prisma.cart.findFirst({
      where: { OR: [{ token }] },
      include: cartInclude,
    });
  }

  async findOrCreate(token: string) {
    let userCart = await this.prisma.cart.findFirst({ where: { token } });
    if (!userCart) {
      userCart = await this.prisma.cart.create({ data: { token } });
    }
    return userCart;
  }

  async addItem(inputToken: string | undefined, dto: CreateCartItemDto) {
    const token = inputToken || crypto.randomUUID();

    const userCart = await this.findOrCreate(token);

    const findCartItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: userCart.id,
        productItemId: dto.productItemId,
        ingredients: {
          every: { id: { in: dto.ingredients ?? [] } },
        },
      },
    });

    if (findCartItem) {
      await this.prisma.cartItem.update({
        where: { id: findCartItem.id },
        data: { quantity: findCartItem.quantity + 1 },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: userCart.id,
          productItemId: dto.productItemId,
          quantity: 1,
          ingredients: {
            connect: dto.ingredients?.map((id) => ({ id })) ?? [],
          },
        },
      });
    }

    const updated = await this.updateTotalAmount(token);
    return { cart: updated, token };
  }

  async updateItem(id: number, token: string | undefined, dto: UpdateCartItemDto) {
    if (!token) throw new NotFoundException('Token not found');

    const cartItem = await this.prisma.cartItem.findFirst({ where: { id } });
    if (!cartItem) throw new NotFoundException('Cart item not found');

    await this.prisma.cartItem.update({
      where: { id },
      data: { quantity: dto.quantity },
    });

    return this.updateTotalAmount(token);
  }

  async removeItem(id: number, token: string | undefined) {
    if (!token) throw new NotFoundException('Token not found');

    const cartItem = await this.prisma.cartItem.findFirst({ where: { id } });
    if (!cartItem) throw new NotFoundException('Cart item not found');

    await this.prisma.cartItem.delete({ where: { id } });

    return this.updateTotalAmount(token);
  }

  async updateTotalAmount(token: string) {
    const userCart = await this.prisma.cart.findFirst({
      where: { token },
      include: cartInclude,
    });

    if (!userCart) {
      throw new BadRequestException('Cart not found');
    }

    const totalAmount = userCart.items.reduce((acc, item) => {
      const ingredientsPrice = item.ingredients.reduce(
        (sum, ingredient) => sum + ingredient.price,
        0,
      );
      return acc + (ingredientsPrice + item.productItem.price) * item.quantity;
    }, 0);

    return this.prisma.cart.update({
      where: { id: userCart.id },
      data: { totalAmount },
      include: cartInclude,
    });
  }
}
