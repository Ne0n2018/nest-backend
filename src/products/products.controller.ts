import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { ProductsService } from './products.service';
import { FindProductsDto } from './dto/find-products.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateProductItemDto } from './dto/create-product-item.dto';
import { UpdateProductItemDto } from './dto/update-product-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { ImageFilePipe } from '../common/pipes/image-file.pipe';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({
    summary: 'Каталог товаров с фильтрами (категории → продукты)',
  })
  findAll(@Query() params: FindProductsDto) {
    return this.products.findAll(params);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Плоский список продуктов для админки' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'take', required: false, example: 20 })
  @ApiQuery({ name: 'query', required: false })
  adminList(
    @Query('page') page?: string,
    @Query('take') take?: string,
    @Query('query') query?: string,
  ) {
    return this.products.adminList(Number(page) || 1, Number(take) || 20, query);
  }

  @Get('search')
  @ApiOperation({ summary: 'Быстрый поиск продуктов по названию (top 5)' })
  @ApiQuery({ name: 'query', required: false, example: 'пепперони' })
  search(@Query('query') query?: string) {
    return this.products.search(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить продукт по ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.products.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({
    summary: 'Создать продукт (только админ)',
    description:
      'multipart/form-data. Обязательно нужно приложить файл в поле "image" — он будет загружен в S3, а ссылка сохранена в imageUrl.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Пепперони' },
        categoryId: { type: 'integer', example: 1 },
        ingredientIds: {
          type: 'string',
          example: '[1,2,5]',
          description: 'JSON-массив или CSV ID ингредиентов',
        },
        image: {
          type: 'string',
          format: 'binary',
          description: 'Изображение продукта (jpeg/png/webp/gif, до 5 МБ)',
        },
      },
      required: ['name', 'categoryId', 'image'],
    },
  })
  @UseInterceptors(FileInterceptor('image'))
  create(
    @Body() dto: CreateProductDto,
    @UploadedFile(new ImageFilePipe()) image: Express.Multer.File,
  ) {
    return this.products.create(dto, image);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({
    summary: 'Обновить продукт (только админ)',
    description:
      'multipart/form-data. Если передан файл в поле "image" — старая картинка удаляется из S3, новая загружается и записывается в imageUrl.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        categoryId: { type: 'integer' },
        ingredientIds: { type: 'string' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('image'))
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
    @UploadedFile(new ImageFilePipe({ optional: true }))
    image?: Express.Multer.File,
  ) {
    return this.products.update(id, dto, image);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Удалить продукт (только админ)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.products.remove(id);
  }

  // --- ProductItem (варианты) ---

  @Post(':id/items')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Добавить вариант (цена/размер/тип) продукту' })
  addItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateProductItemDto,
  ) {
    return this.products.addItem(id, dto);
  }

  @Patch('items/:itemId')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Обновить вариант продукта' })
  updateItem(
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateProductItemDto,
  ) {
    return this.products.updateItem(itemId, dto);
  }

  @Delete('items/:itemId')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Удалить вариант продукта' })
  removeItem(@Param('itemId', ParseIntPipe) itemId: number) {
    return this.products.removeItem(itemId);
  }
}
