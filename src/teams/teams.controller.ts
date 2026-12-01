import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TeamsService } from './teams.service';
import { CreateTeamDto, UpdateTeamDto, AddTeamMemberDto } from './dto/create-team.dto';
import { Team, TeamMember } from './entities/team.entity';

@Controller('teams')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @Public()
  findAll(@Req() req?: any): Team[] {
    const teams = this.teamsService.findAll();
    // Sin sesión (pantalla de Login): devolver catálogo sin exponer PINs de acceso.
    if (!req?.user) {
      return teams.map(({ accessPin, ...safe }) => safe as Team);
    }
    // El Líder solo ve su propio equipo.
    if (req.user.role === UserRole.ROLE_LIDER) return teams.filter((t) => t.id === req.user.teamId);
    return teams;
  }

  @Get('public')
  @Public()
  findPublic(): Array<{ id: string; name: string; slug: string }> {
    return this.teamsService.findAll().map((t) => {
      const safeName = String(t.name || t.id || '').trim();
      return {
        id: t.id,
        name: safeName,
        slug: safeName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
      };
    });
  }

  @Get('summary/kpis')
  getNationalKPIs() {
    return this.teamsService.getNationalKPIs();
  }

  @Post('reset-database')
  @Roles(UserRole.ROLE_NACIONAL)
  resetDatabase(): Promise<Team[]> {
    return this.teamsService.resetCleanDatabase();
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req?: any): Team {
    this.assertTeamAccess(id, req);
    return this.teamsService.findOne(id);
  }

  @Get(':id/budget-summary')
  getTeamBudgetSummary(@Param('id') id: string, @Req() req?: any) {
    this.assertTeamAccess(id, req);
    return this.teamsService.getTeamBudgetSummary(id);
  }

  @Post()
  @Roles(UserRole.ROLE_NACIONAL)
  create(@Body() dto: CreateTeamDto, @Req() req: any): Team {
    const creator = req.user?.email || 'ROLE_NACIONAL';
    return this.teamsService.create(dto, creator);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTeamDto, @Req() req: any): Team {
    this.assertTeamWriteAccess(id, req);
    const updater = req.user?.email || 'ROLE_NACIONAL';
    return this.teamsService.update(id, dto as any, updater);
  }

  @Patch(':id')
  patch(@Param('id') id: string, @Body() dto: UpdateTeamDto, @Req() req: any): Team {
    this.assertTeamWriteAccess(id, req);
    const updater = req.user?.email || 'ROLE_NACIONAL';
    return this.teamsService.update(id, dto as any, updater);
  }

  @Post(':id/members')
  addMember(@Param('id') id: string, @Body() memberDto: AddTeamMemberDto, @Req() req?: any): TeamMember {
    this.assertTeamAccess(id, req);
    return this.teamsService.addMember(id, memberDto);
  }

  /** Un Líder solo puede operar sobre su propio equipo. */
  private assertTeamAccess(teamId: string, req?: any): void {
    if (req?.user?.role === UserRole.ROLE_LIDER && req.user.teamId !== teamId) {
      throw new ForbiddenException('Acceso denegado: solo puede acceder a su propio equipo');
    }
  }

  /** Solo Coordinador Nacional o el Líder dueño del equipo pueden editarlo. */
  private assertTeamWriteAccess(teamId: string, req?: any): void {
    const role = req?.user?.role;
    if (role === UserRole.ROLE_USUARIO || role === UserRole.ROLE_DIRECTOR_GENERAL) {
      throw new ForbiddenException('Acceso denegado: no tiene permisos para modificar equipos');
    }
    this.assertTeamAccess(teamId, req);
  }

  @Delete(':id')
  @Roles(UserRole.ROLE_NACIONAL)
  delete(@Param('id') id: string, @Req() req?: any): { success: boolean; message: string } {
    const deletedBy = req?.user?.email || 'Dirección Nacional';
    return this.teamsService.delete(id, deletedBy);
  }
}
