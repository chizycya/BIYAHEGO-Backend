import { Global, Module } from '@nestjs/common';
import { LookupService } from './lookup.service';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService, LookupService],
  exports: [PrismaService, LookupService],
})
export class PrismaModule {}
