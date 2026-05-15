import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsPositive,
} from 'class-validator';

export class CreateCartItemDto {
  @ApiProperty({ example: 1, description: 'ID варианта товара (ProductItem)' })
  @IsInt()
  @IsPositive()
  productItemId!: number;

  @ApiProperty({
    type: [Number],
    required: false,
    example: [1, 2, 3],
    description: 'Список ID дополнительных ингредиентов',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  ingredients?: number[];
}
