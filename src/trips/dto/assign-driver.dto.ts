
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class AssignDriverDto {
  @ApiProperty({
    example: 5,
    description: 'ID of a user with the driver role. Use null to unassign.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  driver_id!: number | null;
}
