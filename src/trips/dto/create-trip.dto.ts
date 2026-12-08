import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, Min } from 'class-validator';

export class CreateTripDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  route_id!: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  vehicle_id!: number;

  @ApiProperty({ example: 2, description: 'See GET /api/reference/trip-statuses' })
  @IsInt()
  @Min(1)
  trip_status_id!: number;

  @ApiProperty({ example: '2026-12-01T06:30:00+08:00', description: 'ISO 8601 date and time' })
  @IsDateString()
  departure_time!: string;

  @ApiProperty({ example: '2026-12-01T07:05:00+08:00', description: 'Must be later than departure_time' })
  @IsDateString()
  arrival_time!: string;
}
