import { describe, it, expect, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

function makeContext(headers: Record<string, string> = {}) {
  const request: any = { headers };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => (() => {}),
      getClass: () => class {},
    } as any,
  };
}

describe('JwtAuthGuard (@Public support)', () => {
  const jwtService = { verify: vi.fn() } as any;

  it('permite acceso sin token cuando la ruta tiene @Public()', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(true) } as any;
    const guard = new JwtAuthGuard(jwtService, reflector);
    const { context } = makeContext({});
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rechaza con 401 Unauthorized sin token cuando la ruta NO es pública', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) } as any;
    const guard = new JwtAuthGuard(jwtService, reflector);
    const { context } = makeContext({});
    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('decodifica req.user si llega un token válido en una ruta @Public()', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(true) } as any;
    jwtService.verify.mockReturnValueOnce({ sub: 'u1', role: 'ROLE_LIDER', teamId: 'team-pastos' });
    const guard = new JwtAuthGuard(jwtService, reflector);
    const { context, request } = makeContext({ authorization: 'Bearer valid-token' });
    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toEqual({ sub: 'u1', role: 'ROLE_LIDER', teamId: 'team-pastos' });
  });
});
