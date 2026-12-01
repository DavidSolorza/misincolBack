import { Logger } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

/** Rutas que no se registran (healthcheck de Docker cada 15s). */
const SKIP_PATHS = ['/api/health'];

/**
 * Registro de peticiones: método, ruta, código, duración, usuario y motivo del error.
 * Nunca registra contraseñas, PINs, tokens ni valores del body: solo los NOMBRES de los
 * campos enviados (útil para detectar errores de validación "property X should not exist").
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const path = (req.originalUrl || req.url).split('?')[0];
  if (req.method === 'OPTIONS' || SKIP_PATHS.includes(path)) return next();

  const start = Date.now();

  res.on('finish', () => {
    const status = res.statusCode;
    const ms = Date.now() - start;
    const user: any = (req as any).user;
    const who = user ? `${user.email || user.sub} (${user.accessType || user.role})` : 'anónimo';
    const auth = req.headers.authorization ? 'token=sí' : 'token=NO';
    const origin = req.headers.origin ? ` origin=${req.headers.origin}` : '';

    let line = `${req.method} ${path} -> ${status} ${ms}ms | ${who} | ${auth}${origin}`;

    if (status >= 400) {
      const reason = res.locals?.errorReason;
      if (reason) line += ` | motivo: ${reason}`;
      if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
        line += ` | campos: [${Object.keys(req.body).join(', ')}]`;
      }
    }

    if (status >= 500) logger.error(line);
    else if (status >= 400) logger.warn(line);
    else logger.log(line);
  });

  next();
}
