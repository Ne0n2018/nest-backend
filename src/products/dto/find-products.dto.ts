import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class FindProductsDto {
  @ApiPropertyOptional({ description: 'Поиск по названию' })
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional({
    description: 'Сортировка: popular | new | cheap | expensive',
    example: 'popular',
    enum: ['popular', 'new', 'cheap', 'expensive'],
  })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({
    description: 'ID размеров через запятую',
    example: '20,30,40',
  })
  @IsOptional()
  @IsString()
  sizes?: string;

  @ApiPropertyOptional({
    description: 'Типы теста через запятую',
    example: '1,2',
  })
  @IsOptional()
  @IsString()
  pizzaTypes?: string;

  @ApiPropertyOptional({
    description: 'ID ингредиентов через запятую',
    example: '1,2,3',
  })
  @IsOptional()
  @IsString()
  ingredients?: string;

  @ApiPropertyOptional({ description: 'Цена от', example: '0' })
  @IsOptional()
  @IsString()
  priceFrom?: string;

  @ApiPropertyOptional({ description: 'Цена до', example: '1000' })
  @IsOptional()
  @IsString()
  priceTo?: string;
}
