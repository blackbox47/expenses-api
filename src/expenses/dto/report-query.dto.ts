import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/** Accepts `1,2,3` or repeated `?ids=1&ids=2`. */
function toIdList({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === '') return undefined;
  const parts = Array.isArray(value) ? value : String(value).split(',');
  return parts
    .map((part) => String(part).trim())
    .filter(Boolean)
    .map(Number);
}

export class ReportQueryDto {
  /** Inclusive. */
  @IsOptional()
  @IsISO8601()
  from?: string;

  /** Exclusive. */
  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Transform(toIdList)
  @IsInt({ each: true })
  @Min(1, { each: true })
  categoryIds?: number[];

  @IsOptional()
  @Transform(toIdList)
  @IsInt({ each: true })
  @Min(1, { each: true })
  subCategoryIds?: number[];

  /** Matches note, category name, or sub-category name. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxAmount?: number;
}
