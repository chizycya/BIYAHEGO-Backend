import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // The password hash is left out of every query by default, including
    // nested ones, so it can never leak into a response by accident.
    // Login asks for it explicitly with omit: { password_hash: false }.
    super({ omit: { user: { password_hash: true } } });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
