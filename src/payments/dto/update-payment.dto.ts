import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class UpdatePaymentDto {
  @ApiPropertyOptional({ example: 2, description: 'See GET /api/reference/payment-methods' })
  @IsOptional()
  @IsInt()
  @Min(1)
  payment_method_id?: number;

  @ApiPropertyOptional({
    example: 2,
    description: 'See GET /api/reference/payment-statuses. Only an admin can change the status',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  payment_status_id?: number;
}
