import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { REFERENCE_TABLES, ReferenceConfig } from './reference.config';

/** The small part of a Prisma model that every lookup table has in common. */
interface LookupDelegate {
  findMany(args?: object): Promise<Record<string, unknown>[]>;
  findUnique(args: object): Promise<Record<string, unknown> | null>;
  create(args: object): Promise<Record<string, unknown>>;
  update(args: object): Promise<Record<string, unknown>>;
  delete(args: object): Promise<Record<string, unknown>>;
}

@Injectable()
export class ReferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async list(name: string, actor: AuthUser | null) {
    const config = this.config(name);
    if (config.adminOnlyRead) {
      if (!actor) throw new UnauthorizedException('Missing, invalid or expired token');
      if (actor.role !== 'admin') throw new ForbiddenException('You do not have permission to do this');
    }
    return this.delegate(config).findMany({ orderBy: { [config.idField]: 'asc' } });
  }

  create(name: string, body: unknown) {
    const config = this.config(name);
    const data = this.parseBody(config, body, true);
    return this.delegate(config).create({ data });
  }

  async update(name: string, id: number, body: unknown) {
    const config = this.config(name);
    const data = this.parseBody(config, body, false);
    await this.assertNotProtected(config, id);
    return this.delegate(config).update({ where: { [config.idField]: id }, data });
  }

  async remove(name: string, id: number) {
    const config = this.config(name);
    await this.assertNotProtected(config, id);
    return this.delegate(config).delete({ where: { [config.idField]: id } });
  }

  private config(name: string): ReferenceConfig {
    const config = REFERENCE_TABLES[name];
    if (!config) {
      throw new NotFoundException(
        `Unknown reference table "${name}". Allowed: ${Object.keys(REFERENCE_TABLES).join(', ')}`,
      );
    }
    return config;
  }

  private delegate(config: ReferenceConfig): LookupDelegate {
    return this.prisma[config.delegate] as unknown as LookupDelegate;
  }

  private async assertNotProtected(config: ReferenceConfig, id: number) {
    const row = assertFound(
      await this.delegate(config).findUnique({ where: { [config.idField]: id } }),
      'Record',
      id,
    );
    if (config.protectedNames.includes(String(row[config.nameField]))) {
      throw new ConflictException('This value is used by the system and cannot be changed or deleted');
    }
  }

  /** Checks the request body by hand, because each lookup table has different fields. */
  private parseBody(config: ReferenceConfig, body: unknown, requireAll: boolean): Record<string, unknown> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new BadRequestException('The request body must be a JSON object');
    }
    const input = body as Record<string, unknown>;
    const allowed = [config.nameField, ...(config.percentField ? [config.percentField] : [])];
    const errors: string[] = [];

    for (const key of Object.keys(input)) {
      if (!allowed.includes(key)) errors.push(`property ${key} should not exist`);
    }

    const data: Record<string, unknown> = {};
    const nameValue = input[config.nameField];
    if (nameValue !== undefined) {
      if (typeof nameValue !== 'string' || nameValue.trim() === '' || nameValue.trim().length > 50) {
        errors.push(`${config.nameField} must be a text of 1 to 50 characters`);
      } else {
        data[config.nameField] = nameValue.trim();
      }
    } else if (requireAll) {
      errors.push(`${config.nameField} should not be empty`);
    }

    if (config.percentField) {
      const percent = input[config.percentField];
      if (percent !== undefined) {
        const valid =
          typeof percent === 'number' && Number.isFinite(percent) && percent >= 0 && percent <= 100 &&
          Math.round(percent * 100) / 100 === percent;
        if (!valid) errors.push(`${config.percentField} must be a number from 0 to 100 with at most 2 decimals`);
        else data[config.percentField] = percent;
      } else if (requireAll) {
        errors.push(`${config.percentField} should not be empty`);
      }
    }

    if (!requireAll && Object.keys(input).length === 0) errors.push('Send at least one field to update');
    if (errors.length > 0) throw new BadRequestException(errors);
    return data;
  }
}
