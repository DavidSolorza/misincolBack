import { BadRequestException, Injectable, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { Team, TeamMember } from './entities/team.entity';
import { CreateTeamDto, AddTeamMemberDto } from './dto/create-team.dto';
import { INITIAL_TEAMS_DATA } from './helpers/initial-teams.data';
import { JsonDbService } from '../common/db/json-db.service';
import { validatePillarBudgets } from './validators/pillar-budget.validator';
import { UsersService } from '../users/users.service';
import { TeamUsersProvisioner } from './helpers/team-users-provisioner';
import { NotificationDispatcherService } from '../notifications/application/notification-dispatcher.service';
import {
  calculateExecutionPercentage,
  calculateNationalKPIs,
  buildTeamBudgetSummary,
  NationalBudgetKPIs,
  TeamBudgetSummary,
} from './helpers/team-budget.calculator';

@Injectable()
export class TeamsService implements OnModuleInit {
  private teams: Team[] = [...INITIAL_TEAMS_DATA];

  constructor(
    @Optional() private readonly jsonDb?: JsonDbService,
    @Optional() private readonly usersService?: UsersService,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      const stored = await this.jsonDb.read<Team>('teams', []);
      if (Array.isArray(stored)) this.teams = [...stored];
    }
  }

  findAll(): Team[] {
    return this.teams.map((t) => ({
      ...t,
      budgetPercentage: calculateExecutionPercentage(t.executedBudget, t.totalBudget),
    }));
  }

  findOne(id: string): Team {
    const found = this.teams.find((t) => t.id === id);
    if (!found) throw new NotFoundException(`Equipo con ID '${id}' no encontrado.`);
    found.budgetPercentage = calculateExecutionPercentage(found.executedBudget, found.totalBudget);
    return found;
  }

  create(dto: CreateTeamDto, createdBy?: string): Team {
    const totalBudget = Number(dto.totalBudget) || 0;
    const executedBudget = Number(dto.executedBudget) || 0;
    const newTeam: Team = {
      id: `team-${Date.now()}`, ...dto, totalBudget, executedBudget,
      budgetPercentage: calculateExecutionPercentage(executedBudget, totalBudget),
      healthStatus: dto.healthStatus || 'Optimo',
      currentPhaseId: dto.currentPhaseId || 'investigacion',
      pillarBudgets: { investigacion: 0, encarnacion: 0, evangelizacion: 0, entrenamiento: 0, autocuidado: 0 },
      members: [],
      createdBy: createdBy || 'ROLE_NACIONAL',
      updatedBy: createdBy || 'ROLE_NACIONAL',
    };
    if (this.usersService) {
      newTeam.members = TeamUsersProvisioner.provisionTeamAccounts(newTeam, dto, this.usersService);
    } else if (dto.members && dto.members.length > 0) {
      newTeam.members = dto.members.map((name, idx) => ({
        id: `tm-${Date.now()}-${idx + 1}`, teamId: newTeam.id, fullName: name.trim(),
        contactInfo: '', roleInTeam: idx === 0 ? 'Líder Pastoral' : 'Misionero de Campo',
      }));
    }
    this.teams.push(newTeam);
    this.persist();

    if (this.notificationDispatcher) {
      this.notificationDispatcher.notifyTeamCreated({
        teamName: newTeam.name, ethnicity: newTeam.ethnicity || 'Territorial',
        location: newTeam.location, leader: newTeam.leader || 'Líder Pastoral',
        leaderEmail: dto.leaderEmail || '', accessPin: dto.accessPin || 'misincol2026',
        totalBudget: newTeam.totalBudget, membersWithAccounts: dto.membersWithAccounts,
      }).catch(() => {});
    }
    return newTeam;
  }

  update(id: string, updates: Partial<Team> & { members?: any[] }, updatedBy?: string): Team {
    const team = this.findOne(id);
    const cleanUpdates: Record<string, any> = { ...updates };

    if (cleanUpdates.totalBudget !== undefined || cleanUpdates.pillarBudgets !== undefined) {
      const targetTotalBudget = cleanUpdates.totalBudget !== undefined ? Number(cleanUpdates.totalBudget) : team.totalBudget;
      if (targetTotalBudget < 0) {
        throw new BadRequestException(
          `El presupuesto anual del equipo no puede ser negativo ($${targetTotalBudget.toLocaleString('es-CO')} COP).`,
        );
      }

      // Si se reduce totalBudget sin enviar un nuevo desglose de pilares y la suma actual supera el nuevo tope,
      // recalcular los pilares proporcionalmente para mantener consistencia presupuestal.
      if (
        cleanUpdates.totalBudget !== undefined &&
        cleanUpdates.pillarBudgets === undefined &&
        team.pillarBudgets &&
        typeof team.pillarBudgets === 'object'
      ) {
        const entries = Object.entries(team.pillarBudgets);
        const currentSum = entries.reduce((acc, [, amount]) => acc + (Number(amount) || 0), 0);
        if (currentSum > targetTotalBudget && currentSum > 0) {
          const ratio = targetTotalBudget / currentSum;
          const recalculated: Record<string, number> = {};
          let newSum = 0;
          let largestPillar: string | null = null;
          let largestAmount = -1;

          for (const [pillar, amount] of entries) {
            const numericAmount = Number(amount) || 0;
            const scaled = Math.floor(numericAmount * ratio);
            recalculated[pillar] = scaled;
            newSum += scaled;
            if (numericAmount > largestAmount && numericAmount > 0) {
              largestAmount = numericAmount;
              largestPillar = pillar;
            }
          }

          const remainder = Math.floor(targetTotalBudget) - newSum;
          if (remainder > 0 && largestPillar) {
            recalculated[largestPillar] += remainder;
          }

          cleanUpdates.pillarBudgets = recalculated;
        }
      }

      validatePillarBudgets(targetTotalBudget, cleanUpdates.pillarBudgets || team.pillarBudgets);
      cleanUpdates.totalBudget = targetTotalBudget;
    }

    if (Array.isArray(cleanUpdates.members)) {
      const existingByName = new Map((team.members || []).map((m) => [m.fullName?.toLowerCase().trim(), m]));
      cleanUpdates.members = cleanUpdates.members
        .filter((m) => m !== null && m !== undefined)
        .map((m, idx) => {
          if (typeof m === 'string') {
            const trimmed = m.trim();
            const existing = existingByName.get(trimmed.toLowerCase());
            return existing || {
              id: `tm-${Date.now()}-${idx + 1}`,
              teamId: team.id,
              fullName: trimmed,
              contactInfo: '',
              roleInTeam: idx === 0 ? 'Líder Pastoral' : 'Misionero de Campo',
            };
          }
          return m;
        });
    }

    Object.assign(team, cleanUpdates, { updatedBy: updatedBy || team.updatedBy });
    team.budgetPercentage = calculateExecutionPercentage(team.executedBudget, team.totalBudget);
    this.persist();
    return team;
  }

  addMember(teamId: string, memberDto: AddTeamMemberDto): TeamMember {
    const team = this.findOne(teamId);
    const newMember: TeamMember = { id: `tm-${Date.now()}`, teamId, ...memberDto };
    team.members.push(newMember);
    this.persist();
    const email = memberDto.contactInfo?.trim().toLowerCase();
    if (email && email.includes('@')) {
      const pin = (team as any).accessPin || 'misincol2026';
      if (this.usersService && !this.usersService.findByEmail(email)) {
        try {
          this.usersService.create({ email, fullName: memberDto.fullName, password: pin, role: 'ROLE_USUARIO' as any, teamId }, 'ROLE_NACIONAL', true);
        } catch {}
      }
      this.notificationDispatcher?.notifyUserCreated({
        fullName: memberDto.fullName, email, password: pin, roleName: memberDto.roleInTeam || 'Integrante de Equipo',
        teamName: team.name, ethnicity: team.ethnicity, location: team.location,
      }).catch(() => {});
    }
    return newMember;
  }

  delete(id: string, deletedBy = 'Dirección Nacional'): { success: boolean; message: string } {
    const index = this.teams.findIndex((t) => t.id === id);
    if (index === -1) throw new NotFoundException(`Equipo con ID '${id}' no encontrado.`);
    const [removed] = this.teams.splice(index, 1);
    this.persist();
    if (this.notificationDispatcher && removed) {
      this.notificationDispatcher.notifyTeamDeleted({
        teamName: removed.name, leaderName: removed.leader || 'Sin asignar', deletedBy,
      }).catch(() => {});
    }
    return { success: true, message: `Equipo '${id}' eliminado correctamente.` };
  }

  async resetCleanDatabase(): Promise<Team[]> {
    this.teams = [...INITIAL_TEAMS_DATA];
    this.persist();
    return this.findAll();
  }

  private persist(): void {
    if (this.jsonDb) this.jsonDb.write('teams', this.teams).catch(() => {});
  }

  getNationalKPIs(): NationalBudgetKPIs {
    return calculateNationalKPIs(this.teams);
  }

  getTeamBudgetSummary(teamId: string): TeamBudgetSummary {
    return buildTeamBudgetSummary(this.findOne(teamId));
  }
}
