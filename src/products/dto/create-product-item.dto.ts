import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class CreateProductItemDto {
  @ApiProperty({ example: 25, description: 'Цена в белорусских рублях (BYN)' })
  @IsInt()
  @Min(0)
  price!: number;

  @ApiProperty({
    example: 30,
    required: false,
    description: 'Размер пиццы в см (20/30/40). Для не-пицц — null',
  })
  @IsOptional()
  @IsInt()
  size?: number | null;

  @ApiProperty({
    example: 1,
    required: false,
    description: 'Тип теста (1 — традиционное, 2 — тонкое). Для не-пицц — null',
  })
  @IsOptional()
  @IsInt()
  pizzaType?: number | null;
}
