import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { MetricsService } from '../metrics/metrics.service';
import { S3Service } from '../s3/s3.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateProductItemDto } from './dto/create-product-item.dto';
import { UpdateProductItemDto } from './dto/update-product-item.dto';

export interface FindProductsParams {
  query?: string;
  sortBy?: string;
  sizes?: string;
  pizzaTypes?: string;
  ingredients?: string;
  priceFrom?: string;
  priceTo?: string;
}

const DEFAULT_MIN_PRICE = 0;
const DEFAULT_MAX_PRICE = 1000;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export function buildS3Key(folder: string, file: Express.Multer.File): string {
  const ext =
    extname(file.originalname).toLowerCase() || MIME_TO_EXT[file.mimetype] || '';
  return `${folder}/${randomUUID()}${ext}`;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
    private readonly s3: S3Service,
  ) {}

  search(query = '') {
    return this.prisma.product.findMany({
      where: {
        name: { contains: query, mode: 'insensitive' },
      },
      take: 5,
    });
  }

  async findAll(params: FindProductsParams) {
    const sizes = params.sizes?.split(',').map(Number);
    const pizzaTypes = params.pizzaTypes?.split(',').map(Number);
    const ingredientsIdArr = params.ingredients?.split(',').map(Number);

    const minPrice = Number(params.priceFrom) || DEFAULT_MIN_PRICE;
    const maxPrice = Number(params.priceTo) || DEFAULT_MAX_PRICE;

    const sortBy = params.sortBy || 'popular';

    /**
     * Сортировка, которую можно сделать на уровне Prisma (по полям продукта).
     * Сортировки по цене считаем уже в JS — их в Prisma over-relation так просто
     * не сделать (нужен или raw SQL, или агрегация).
     */
    const productOrderBy: Prisma.ProductOrderByWithRelationInput[] = (() => {
      switch (sortBy) {
        case 'new':
          return [{ id: 'desc' }];
        case 'cheap':
        case 'expensive':
          // финальная сортировка ниже в JS, тут просто стабильный порядок
          return [{ id: 'desc' }];
        case 'popular':
        default:
          return [{ orderCount: 'desc' }, { id: 'desc' }];
      }
    })();

    const categories = await this.prisma.category.findMany({
      include: {
        products: {
          orderBy: productOrderBy,
          where: {
            ingredients: ingredientsIdArr
              ? { some: { id: { in: ingredientsIdArr } } }
              : undefined,
            items: {
              some: {
                size: { in: sizes },
                pizzaType: { in: pizzaTypes },
                price: { gte: minPrice, lte: maxPrice },
              },
            },
          },
          include: {
            ingredients: true,
            items: {
              where: { price: { gte: minPrice, lte: maxPrice } },
              orderBy: { price: 'asc' },
            },
          },
        },
      },
    });

    if (sortBy === 'cheap' || sortBy === 'expensive') {
      const dir = sortBy === 'cheap' ? 1 : -1;
      const minItemPrice = (p: { items: { price: number }[] }) =>
        p.items.length > 0
          ? Math.min(...p.items.map((it) => it.price))
          : sortBy === 'cheap'
            ? Number.POSITIVE_INFINITY
            : Number.NEGATIVE_INFINITY;
      for (const category of categories) {
        category.products.sort(
          (a, b) => (minItemPrice(a) - minItemPrice(b)) * dir,
        );
      }
    }

    return categories;
  }

  // Для админки — плоский список с пагинацией
  async adminList(page = 1, take = 20, query?: string) {
    const skip = (page - 1) * take;
    const where: Prisma.ProductWhereInput = query
      ? { name: { contains: query, mode: 'insensitive' } }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'desc' },
        include: {
          category: true,
          items: { orderBy: { price: 'asc' } },
          ingredients: true,
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, take };
  }

  async findOne(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        ingredients: true,
        items: true,
        category: true,
      },
    });

    if (product) {
      this.metrics.trackProductView(product.id, product.name);
    }

    return product;
  }

  async create(dto: CreateProductDto, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Необходимо загрузить изображение');
    }
    await this.assertCategoryExists(dto.categoryId);

    const imageUrl = await this.s3.uploadImage(
      buildS3Key('products', file),
      file.buffer,
      file.mimetype,
    );

    return this.prisma.product.create({
      data: {
        name: dto.name,
        imageUrl,
        categoryId: dto.categoryId,
        ingredients: dto.ingredientIds
          ? { connect: dto.ingredientIds.map((id) => ({ id })) }
          : undefined,
      },
      include: { items: true, ingredients: true, category: true },
    });
  }

  async update(
    id: number,
    dto: UpdateProductDto,
    file?: Express.Multer.File,
  ) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Продукт не найден');
    if (dto.categoryId) await this.assertCategoryExists(dto.categoryId);

    let imageUrl: string | undefined;
    if (file) {
      imageUrl = await this.s3.uploadImage(
        buildS3Key('products', file),
        file.buffer,
        file.mimetype,
      );
      await this.s3.deleteByUrl(existing.imageUrl);
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        imageUrl,
        categoryId: dto.categoryId,
        ingredients: dto.ingredientIds
          ? { set: dto.ingredientIds.map((iid) => ({ id: iid })) }
          : undefined,
      },
      include: { items: true, ingredients: true, category: true },
    });
  }

  async remove(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!product) throw new NotFoundException('Продукт не найден');

    try {
      await this.prisma.productItem.deleteMany({ where: { productId: id } });
      await this.prisma.product.delete({ where: { id } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        throw new ConflictException(
          'Продукт используется в существующих заказах/корзинах',
        );
      }
      throw e;
    }

    await this.s3.deleteByUrl(product.imageUrl);

    return { ok: true };
  }

  // ---- ProductItem (варианты) ----

  async addItem(productId: number, dto: CreateProductItemDto) {
    await this.assertProductExists(productId);
    return this.prisma.productItem.create({
      data: {
        productId,
        price: dto.price,
        size: dto.size ?? null,
        pizzaType: dto.pizzaType ?? null,
      },
    });
  }

  async updateItem(itemId: number, dto: UpdateProductItemDto) {
    const existing = await this.prisma.productItem.findUnique({
      where: { id: itemId },
    });
    if (!existing) throw new NotFoundException('Вариант товара не найден');

    return this.prisma.productItem.update({
      where: { id: itemId },
      data: {
        price: dto.price,
        size: dto.size,
        pizzaType: dto.pizzaType,
      },
    });
  }

  async removeItem(itemId: number) {
    const existing = await this.prisma.productItem.findUnique({
      where: { id: itemId },
    });
    if (!existing) throw new NotFoundException('Вариант товара не найден');

    try {
      await this.prisma.productItem.delete({ where: { id: itemId } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        throw new ConflictException(
          'Вариант используется в корзинах и не может быть удалён',
        );
      }
      throw e;
    }
    return { ok: true };
  }

  private async assertProductExists(id: number) {
    const exists = await this.prisma.product.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Продукт не найден');
  }

  private async assertCategoryExists(id: number) {
    const exists = await this.prisma.category.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Категория не найдена');
  }
}
