import { IsEnum, IsString, IsNumber, IsOptional, IsUrl } from 'class-validator';
import { TimberCategory } from '../timber.entity';

export class CreateTimberDto {
  @IsEnum(TimberCategory)
  category: TimberCategory;

  @IsString()
  type: string;

  @IsString()
  size: string;

  @IsNumber()
  price: number;

  @IsOptional()
  @IsString()
  priceUnit?: string;

  @IsOptional()
  @IsUrl()
  productUrl?: string;

  @IsOptional()
  @IsString()
  quickCode?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  isAvailable?: boolean;
}
