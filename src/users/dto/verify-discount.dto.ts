
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class VerifyDiscountDto {
  @ApiProperty({
    example: 2,
    description: 'Discount ID from GET /api/reference/discounts',
  })
  @IsInt()
  @Min(1)
  discount_id!: number;
}
