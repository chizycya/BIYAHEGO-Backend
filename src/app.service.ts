import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'BiyaheGo API is running successfully!!';
  }
}
