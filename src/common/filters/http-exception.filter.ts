import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Error interno del servidor';

    // Motivo legible para el registro de peticiones (request-logger.middleware)
    const raw: any = typeof message === 'object' ? (message as any).message ?? message : message;
    response.locals.errorReason = Array.isArray(raw) ? raw.join('; ') : String(raw);
    if (!(exception instanceof HttpException)) {
      this.logger.error(exception instanceof Error ? exception.stack || exception.message : String(exception));
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      timestamp: new Date().toISOString(),
      error: typeof message === 'object' ? message : { message },
    });
  }
}

