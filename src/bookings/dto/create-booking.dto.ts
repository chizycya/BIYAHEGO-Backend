import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({ example: 1, description: 'A customer can only use their own user_id' })
  @IsInt()
  @Min(1)
  user_id!: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  trip_id!: number;

  @ApiProperty({ example: 2, description: 'See GET /api/trips/:id/seats' })
  @IsInt()
  @Min(1)
  seat_id!: number;

  @ApiPropertyOptional({ example: 2, description: 'See GET /api/reference/discounts. Defaults to "None"' })
  @IsOptional()
  @IsInt()
  @Min(1)
  discount_id?: number;

  @ApiProperty({ example: 1, description: 'See GET /api/reference/payment-methods' })
  @IsInt()
  @Min(1)
  payment_method_id!: number;
}
