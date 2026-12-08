import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/** Turns known database errors into clear HTTP errors (404 and 409). */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    let statusCode = 500;
    let error = 'Internal Server Error';
    let message = 'Internal server error';

    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta as { target?: unknown } | undefined)?.target;
        const fields = Array.isArray(target) ? target.join(', ') : typeof target === 'string' ? target : '';
        statusCode = 409;
        error = 'Conflict';
        message = fields
          ? `A record with the same value already exists (${fields})`
          : 'A record with the same value already exists';
        break;
      }
      case 'P2003':
        statusCode = 409;
        error = 'Conflict';
        message = 'This record is linked to other records, or it points to a record that does not exist';
        break;
      case 'P2025':
        statusCode = 404;
        error = 'Not Found';
        message = 'Record not found';
        break;
      case 'P2034':
        statusCode = 409;
        error = 'Conflict';
        message = 'Another request changed the same data at the same time. Please try again';
        break;
      default:
        this.logger.error(`Unhandled database error ${exception.code}: ${exception.message}`);
    }

    response.status(statusCode).json({ message, error, statusCode });
  }
}
