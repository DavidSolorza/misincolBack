import { BadRequestException, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JsonDbService } from '../common/db/json-db.service';
import { UserRole, normalizeUserRole } from '../common/enums/user-role.enum';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { LoginDto } from './dto/login.dto';

interface LedTeam {
  id: string;
  name?: string;
  leader?: string;
  leaderEmail?: string;
  accessPin?: string;
}

/** Únicos dos tipos de acceso del sistema, cada uno con su propia vista. */
export enum AccessType {
  COORDINADOR = 'COORDINADOR',
  LIDER = 'LIDER',
}

export const ACCESS_VIEW: Record<AccessType, string> = {
  [AccessType.COORDINADOR]: 'ADMIN_DASHBOARD',
  [AccessType.LIDER]: 'TEAM_VIEW',
};

/**
 * Reglas de acceso (solo dos clases):
 *  - Contraseña de Coordinador de Equipos  -> sesión COORDINADOR (ROLE_NACIONAL) -> Dashboard administrativo.
 *  - Contraseña / PIN de Líder de Equipo   -> sesión LIDER (ROLE_LIDER) -> Vista del equipo (objetivos, etc.).
 *
 * Un coordinador que además lidera un equipo entra a una u otra vista según la
 * contraseña que use. La sesión de líder NUNCA lleva permisos de coordinador.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
    @Optional() private readonly jsonDb?: JsonDbService,
  ) {}

  async validateAndLogin(dto: LoginDto) {
    const rawIdentifier = dto.identifier || dto.email;
    const rawPassword = dto.pin || dto.password;

    if (!rawIdentifier || !rawPassword) {
      throw new BadRequestException('Debe ingresar usuario/correo y contraseña/PIN');
    }

    const cleanId = rawIdentifier.trim().toLowerCase();
    const cleanSecret = rawPassword.trim();
    const teams = await this.loadTeams();

    // Si el identificador es el ID de un equipo, el acceso queda limitado a ese equipo (solo vista de líder).
    const teamById = teams.find((t) => t.id?.toLowerCase() === cleanId);

    let user = this.usersService.findByEmail(cleanId);
    if (!user) {
      const matched = this.usersService.findAll().find((u) => u.teamId && u.teamId.toLowerCase() === cleanId);
      if (matched) user = this.usersService.findById(matched.id);
    }
    if (!user && teamById?.leaderEmail) {
      user = this.usersService.findByEmail(teamById.leaderEmail);
    }
    if (!user && (cleanId === 'admin' || cleanId === 'director')) {
      user =
        this.usersService.findByEmail('hudisapastos@misincol.org') ||
        this.usersService.findByEmail('admin@misincol.org') ||
        this.usersService.findByEmail('director@misincol.org');
    }

    if (!user) throw this.invalidCredentials();

    // 1. PIN / contraseña de Líder de un equipo que el usuario lidera -> Vista del equipo
    const ledTeams = this.teamsLedBy(user, teams, teamById);
    const pinTeams = ledTeams.filter((t) => this.samePin(t.accessPin, cleanSecret));
    const pinTeam = (dto.teamId && pinTeams.find((t) => t.id === dto.teamId)) || pinTeams[0];
    if (pinTeam) {
      return this.buildSession(user, AccessType.LIDER, pinTeam.id, pinTeam.leader || user.fullName);
    }

    const ownPasswordOk =
      this.usersService.verifyOwnPassword(user, cleanSecret) ||
      this.usersService.verifyLegacyPassword(user, cleanSecret);
    if (!ownPasswordOk) throw this.invalidCredentials();

    // 2. Contraseña de Coordinador de Equipos -> Dashboard administrativo
    //    (no aplica si se ingresó con el ID de un equipo: ese acceso es solo de líder)
    if (this.isCoordinatorAccount(user)) {
      if (teamById) throw this.invalidCredentials();
      return this.buildSession(user, AccessType.COORDINADOR, null);
    }

    // 3. Cualquier otra cuenta (líder / integrante) con su contraseña -> Vista de su equipo
    const teamId = user.teamId || teamById?.id || ledTeams[0]?.id;
    if (!teamId) throw this.invalidCredentials();
    return this.buildSession(user, AccessType.LIDER, teamId);
  }

  private buildSession(user: User, accessType: AccessType, teamId: string | null, displayName?: string) {
    const isCoordinator = accessType === AccessType.COORDINADOR;
    const role = isCoordinator ? UserRole.ROLE_NACIONAL : UserRole.ROLE_LIDER;
    const view = ACCESS_VIEW[accessType];
    const payload = { sub: user.id, email: user.email, role, accessType, view, teamId: teamId || null, isCoordinator };
    const accessToken = this.jwtService.sign(payload);

    return {
      success: true,
      token: accessToken,
      accessToken,
      accessType,
      view,
      user: {
        id: user.id,
        email: user.email,
        fullName: displayName || user.fullName,
        role,
        accessType,
        view,
        teamId: teamId || null,
        isCoordinator,
        loginMode: accessType,
      },
    };
  }

  private isCoordinatorAccount(user: User): boolean {
    const normalized = normalizeUserRole(user.role);
    return normalized === UserRole.ROLE_NACIONAL || normalized === UserRole.ROLE_DIRECTOR_GENERAL;
  }

  /** Equipos que el usuario lidera: por correo del líder o por el equipo asignado a su cuenta. */
  private teamsLedBy(user: User, teams: LedTeam[], restrictTo?: LedTeam): LedTeam[] {
    const email = user.email.toLowerCase();
    return teams.filter(
      (t) =>
        (!restrictTo || t.id === restrictTo.id) &&
        ((t.leaderEmail || '').trim().toLowerCase() === email || (!!user.teamId && t.id === user.teamId)),
    );
  }

  private samePin(pin: string | undefined, secret: string): boolean {
    const clean = (pin || '').trim();
    return clean !== '' && clean.toLowerCase() === secret.toLowerCase();
  }

  private async loadTeams(): Promise<LedTeam[]> {
    if (!this.jsonDb) return [];
    try {
      const teams = await this.jsonDb.read<LedTeam>('teams', []);
      return Array.isArray(teams) ? teams : [];
    } catch {
      return [];
    }
  }

  private invalidCredentials() {
    return new UnauthorizedException('Credenciales incorrectas. Verifique el usuario y el PIN de acceso.');
  }
}
