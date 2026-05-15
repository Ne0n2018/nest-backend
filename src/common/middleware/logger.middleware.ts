import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') ?? '';
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const { statusCode } = res;
      const contentLength = res.get('content-length') ?? '-';
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

      const message = `${method} ${originalUrl} ${statusCode} ${contentLength}b - ${durationMs.toFixed(1)}ms - ${ip} ${userAgent}`;

      if (statusCode >= 500) {
        this.logger.error(message);
      } else if (statusCode >= 400) {
        this.logger.warn(message);
      } else {
        this.logger.log(message);
      }
    });

    next();
  }
}
