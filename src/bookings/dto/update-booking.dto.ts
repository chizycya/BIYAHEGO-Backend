import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class UpdateBookingDto {
  @ApiProperty({
    example: 3,
    description: 'See GET /api/reference/booking-statuses. A customer can only set Cancelled',
  })
  @IsInt()
  @Min(1)
  booking_status_id!: number;
}
