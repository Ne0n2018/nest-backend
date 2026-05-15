import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

/**
 * Парсит `ingredientIds` из multipart/form-data.
 * Поддерживает форматы:
 *   - JSON-массив:  "[1,2,5]"
 *   - CSV:          "1,2,5"
 *   - повторяющееся поле: ["1","2","5"]
 *   - одиночное число: "1"
 */
const toIntArray = ({ value }: { value: unknown }): number[] | undefined => {
  if (value === undefined || value === null || value === '') return undefined;

  if (Array.isArray(value)) {
    return value
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n));
        }
      } catch {
        /* fall through */
      }
    }
    return trimmed
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return [value];
  }
  return undefined;
};

export class CreateProductDto {
  @ApiProperty({ example: 'Пепперони' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: 1, description: 'ID категории' })
  @Type(() => Number)
  @IsInt()
  categoryId!: number;

  @ApiPropertyOptional({
    example: [1, 2, 5],
    description:
      'Массив ID ингредиентов. В multipart можно передать как JSON-массив или CSV "1,2,5".',
    type: [Number],
  })
  @Transform(toIntArray)
  @IsArray()
  @IsInt({ each: true })
  @ArrayUnique()
  @IsOptional()
  ingredientIds?: number[];
}
