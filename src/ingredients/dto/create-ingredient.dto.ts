import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsString, Min, MinLength } from 'class-validator';

export class CreateIngredientDto {
  @ApiProperty({ example: 'Моцарелла' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: 5, description: 'Цена в белорусских рублях (BYN)' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price!: number;
}
