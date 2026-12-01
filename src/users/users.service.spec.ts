import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { UserRole } from '../common/enums/user-role.enum';
import { SecurityService } from '../security/security.service';

describe('UsersService (Unit & Persistence Tests)', () => {
  let usersService: UsersService;
  let mockJsonDb: { read: ReturnType<typeof vi.fn>; write: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockJsonDb = {
      read: vi.fn(),
      write: vi.fn().mockResolvedValue(undefined),
    };
    usersService = new UsersService(mockJsonDb as any);
  });

  it('debe editar los datos individuales de un usuario (nombre, correo, teléfono y equipo) y persistir en disco', () => {
    const updated = usersService.update(
      'usr-team-wayuu',
      {
        fullName: 'Líder Wayúu Actualizado',
        email: 'nuevo.wayuu@misincol.org',
        phone: '+57 310 555 1234',
        teamId: 'team-pastos',
      },
      'hudisapastos@misincol.org',
    );

    expect(updated.fullName).toBe('Líder Wayúu Actualizado');
    expect(updated.email).toBe('nuevo.wayuu@misincol.org');
    expect(updated.phone).toBe('+57 310 555 1234');
    expect(updated.teamId).toBe('team-pastos');
    expect(updated.updatedBy).toBe('hudisapastos@misincol.org');
    expect((updated as any).passwordHash).toBeUndefined();
    expect(mockJsonDb.write).toHaveBeenCalledWith('users', expect.any(Array));
  });

  it('debe rechazar con ConflictException si al editar se asigna un correo ya existente en otro usuario', () => {
    expect(() => {
      usersService.update('usr-team-wayuu', { email: 'pastos@misincol.org' });
    }).toThrow(ConflictException);
  });

  it('debe lanzar NotFoundException al intentar editar un usuario inexistente', () => {
    expect(() => {
      usersService.update('usr-no-existe', { fullName: 'Fantasma' });
    }).toThrow(NotFoundException);
  });

  it('debe cargar los usuarios persistidos al iniciar el módulo (onModuleInit)', async () => {
    mockJsonDb.read.mockResolvedValueOnce([
      {
        id: 'usr-persisted-1',
        email: 'persistido@misincol.org',
        fullName: 'Usuario Persistido',
        role: UserRole.ROLE_LIDER,
        phone: '+57 300 111 2222',
        teamId: 'team-wayuu',
      },
    ]);

    await usersService.onModuleInit();

    const all = usersService.findAll();
    expect(all.length).toBe(1);
    expect(all[0].email).toBe('persistido@misincol.org');
    expect(all[0].phone).toBe('+57 300 111 2222');
  });

  it('debe reflejar inmediatamente en UsersService.findAll() los usuarios guardados por SecurityService.syncUsers()', async () => {
    mockJsonDb.read.mockResolvedValueOnce([]);
    const securityService = new SecurityService(mockJsonDb as any, undefined, usersService);

    const res = await securityService.syncUsers([
      {
        id: 'usr-synced-1',
        fullName: 'Misionero Sincronizado',
        email: 'sync@misincol.org',
        role: UserRole.ROLE_LIDER,
        teamId: 'team-pastos',
        phone: '+57 320 999 0000',
      },
    ]);

    expect(res.savedCount).toBe(1);
    const found = usersService.findAll();
    expect(found.some((u) => u.email === 'sync@misincol.org' && u.fullName === 'Misionero Sincronizado')).toBe(true);
  });
});
