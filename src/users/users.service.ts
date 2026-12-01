import { ConflictException, Injectable, Logger, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { JsonDbService } from '../common/db/json-db.service';
import { UserRole, normalizeUserRole } from '../common/enums/user-role.enum';
import { NotificationDispatcherService } from '../notifications/application/notification-dispatcher.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

const ROLE_LABELS: Record<string, string> = {
  [UserRole.ROLE_NACIONAL]: 'Coordinador de Equipos',
  [UserRole.ROLE_DIRECTOR_GENERAL]: 'Director General',
  [UserRole.ROLE_LIDER]: 'Líder de Equipo',
  [UserRole.ROLE_USUARIO]: 'Usuario de Equipo',
};

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  private users: User[] = [];

  constructor(
    @Optional() private readonly jsonDb?: JsonDbService,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {
    this.seedDefaultUsers();
  }

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      const now = new Date().toISOString();
      const defaultHugo: User[] = [{
        id: 'usr-hugo-1', email: 'hudisapastos@misincol.org', fullName: 'Hugo Solorza',
        passwordHash: this.hashPassword('admin2026'), role: UserRole.ROLE_NACIONAL,
        createdAt: now, updatedAt: now, createdBy: 'SYSTEM',
      }];
      const stored = await this.jsonDb.read<User>('users', defaultHugo);
      if (Array.isArray(stored) && stored.length > 0) {
        this.users = stored.map((u) => ({
          ...u,
          role: normalizeUserRole(u.role),
          fullName: u.fullName || (u as any).name || 'Hugo Solorza',
          passwordHash: u.passwordHash || this.hashPassword('admin2026'),
        }));
      } else {
        this.users = defaultHugo;
        await this.jsonDb.write('users', this.users);
      }
    }
  }

  private hashPassword(password: string): string {
    return createHash('sha256').update(password.trim()).digest('hex');
  }

  private seedDefaultUsers(): void {
    const now = new Date().toISOString();
    const mk = (id: string, email: string, fullName: string, pass: string, role: UserRole, teamId?: string): User => ({
      id, email, fullName, passwordHash: this.hashPassword(pass), role, teamId, createdAt: now, updatedAt: now, createdBy: 'SYSTEM',
    });
    this.users = [
      mk('usr-hugo-1', 'hudisapastos@misincol.org', 'Hugo Solorza', 'admin2026', UserRole.ROLE_NACIONAL),
      mk('usr-admin-1', 'director@misincol.org', 'Coordinador Nacional Misincol', 'admin2026', UserRole.ROLE_NACIONAL),
      mk('usr-admin-2', 'admin@misincol.org', 'Administrador Misincol', 'password123', UserRole.ROLE_NACIONAL),
      mk('usr-team-wayuu', 'wayuu@misincol.org', 'Líder Misión Wayúu', 'wayuu2026', UserRole.ROLE_LIDER, 'team-wayuu'),
      mk('usr-team-pastos', 'pastos@misincol.org', 'Líder Misión Pastos', 'pastos2026', UserRole.ROLE_LIDER, 'team-pastos'),
    ];
  }

  findByEmail(email: string): User | undefined {
    const clean = email.trim().toLowerCase();
    return this.users.find((u) => u.email.toLowerCase() === clean);
  }

  findById(id: string): User {
    const user = this.users.find((u) => u.id === id);
    if (!user) throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    return user;
  }

  findAll(role?: UserRole, teamId?: string): Omit<User, 'passwordHash'>[] {
    let result = [...this.users];
    if (role) result = result.filter((u) => u.role === role);
    if (teamId) result = result.filter((u) => u.teamId === teamId);
    return result.map(({ passwordHash, ...rest }) => rest);
  }

  create(dto: CreateUserDto, createdBy?: string, skipWelcomeEmail = false): Omit<User, 'passwordHash'> {
    if (this.findByEmail(dto.email)) throw new ConflictException(`El correo ${dto.email} ya está registrado`);
    const now = new Date().toISOString();
    const newUser: User = {
      id: randomUUID(), email: dto.email.trim().toLowerCase(), fullName: dto.fullName.trim(),
      passwordHash: this.hashPassword(dto.password), role: dto.role, teamId: dto.teamId,
      createdAt: now, updatedAt: now, createdBy: createdBy || 'ROLE_NACIONAL', updatedBy: createdBy || 'ROLE_NACIONAL',
    };
    this.users.push(newUser);
    this.persist();
    if (!skipWelcomeEmail && this.notificationDispatcher) {
      this.notificationDispatcher.notifyUserCreated({
        fullName: newUser.fullName, email: newUser.email, password: dto.password,
        roleName: ROLE_LABELS[newUser.role] || newUser.role, teamName: dto.teamId,
      }).catch(() => {});
    }
    const { passwordHash, ...safeUser } = newUser;
    return safeUser;
  }

  update(id: string, dto: UpdateUserDto, updatedBy?: string): Omit<User, 'passwordHash'> {
    const user = this.findById(id);

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      const existingWithEmail = this.findByEmail(normalizedEmail);
      if (existingWithEmail && existingWithEmail.id !== id) {
        throw new ConflictException(`El correo ${dto.email} ya está registrado`);
      }
      user.email = normalizedEmail;
    }

    if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) user.phone = dto.phone.trim();
    if (dto.teamId !== undefined) user.teamId = dto.teamId.trim() || undefined;
    if (dto.teamName !== undefined) user.teamName = dto.teamName.trim();
    if (dto.territory !== undefined) user.territory = dto.territory.trim();
    if (dto.role !== undefined) user.role = normalizeUserRole(dto.role);

    user.updatedAt = new Date().toISOString();
    if (updatedBy) user.updatedBy = updatedBy;

    this.persist();
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  /** Sincroniza el caché en memoria con los usuarios persistidos (ej. tras POST /security/users/sync). */
  replaceUsersCache(rawUsers: any[]): void {
    if (!Array.isArray(rawUsers) || rawUsers.length === 0) return;
    const now = new Date().toISOString();
    this.users = rawUsers.map((u) => ({
      ...u,
      id: u.id || randomUUID(),
      email: (u.email || '').trim().toLowerCase(),
      fullName: u.fullName || u.name || 'Usuario Misincol',
      role: normalizeUserRole(u.role),
      passwordHash: u.passwordHash || this.hashPassword('admin2026'),
      createdAt: u.createdAt || now,
      updatedAt: u.updatedAt || now,
    }));
  }

  updateRole(id: string, newRole: UserRole, updatedBy?: string): Omit<User, 'passwordHash'> {
    const user = this.findById(id);
    user.role = newRole;
    user.updatedAt = new Date().toISOString();
    if (updatedBy) user.updatedBy = updatedBy;
    this.persist();
    if (this.notificationDispatcher) {
      this.notificationDispatcher.notifyRoleChange({
        fullName: user.fullName, email: user.email, newRoleName: ROLE_LABELS[newRole] || newRole,
        performedBy: updatedBy || 'Dirección Nacional',
      }).catch(() => {});
    }
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  verifyPassword(user: User, plainPassword: string): boolean {
    return this.verifyOwnPassword(user, plainPassword) || this.verifyLegacyPassword(user, plainPassword);
  }

  /** Valida únicamente la contraseña registrada del usuario. */
  verifyOwnPassword(user: User, plainPassword: string): boolean {
    return user.passwordHash === this.hashPassword(plainPassword);
  }

  /** Claves heredadas del coordinador principal (compatibilidad con accesos previos). */
  verifyLegacyPassword(user: User, plainPassword: string): boolean {
    if (user.email.toLowerCase() === 'hudisapastos@misincol.org') {
      // Nota: 'pastos2026' NO va aquí; es el PIN de Líder del equipo Pastos (vista de equipo).
      return ['admin2026', 'misincol2026', 'password123'].includes(plainPassword.trim());
    }
    return false;
  }

  private persist(): void {
    if (this.jsonDb) {
      this.jsonDb.write('users', this.users).catch((err) => {
        this.logger.error(`Error persistiendo usuarios en disco/BD: ${err?.message || err}`);
      });
    }
  }
}
