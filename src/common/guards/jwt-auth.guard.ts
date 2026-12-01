import { Injectable, CanActivate, ExecutionContext, Optional, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JWT_CONFIG } from '../../config/jwt.config';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Optional() private readonly reflector?: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector?.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      if (isPublic) {
        return true;
      }
      // Acceso anónimo SOLO en desarrollo local y solo si se habilita explícitamente.
      // En producción nunca se permite, sin importar ALLOW_DEV_ANONYMOUS.
      if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_ANONYMOUS === 'true') {
        request.user = {
          sub: 'usr-hugo-1',
          email: 'hudisapastos@misincol.org',
          fullName: 'Hugo Solorza',
          role: 'ROLE_NACIONAL',
        };
        return true;
      }
      throw new UnauthorizedException('Token de autorización no proporcionado');
    }

    const [bearer, token] = authHeader.split(' ');
    if (bearer !== 'Bearer' || !token) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Formato de token inválido (use Bearer <token>)');
    }

    try {
      const payload = this.jwtService.verify(token, { secret: JWT_CONFIG.secret });
      request.user = payload;
      return true;
    } catch {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Token inválido o expirado');
    }
  }
}

