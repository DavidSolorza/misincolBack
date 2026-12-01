import { BadRequestException, Injectable, ForbiddenException, OnModuleInit, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Activity, ActivityStatus } from './entities/activity.entity';
import { ACTIVITY_STATUS_VALUES, CreateActivityDto, UpdateActivityDto } from './dto/create-activity.dto';
import { BaseInMemoryService } from '../common/services/base-in-memory.service';
import { JsonDbService } from '../common/db/json-db.service';
import { normalizeEssentialArea, normalizeStageForArea } from '../common/validators/is-stage-consistent.validator';

@Injectable()
export class ActivitiesService extends BaseInMemoryService<Activity> implements OnModuleInit {
  protected readonly entityName = 'Actividad';

  constructor(@Optional() private readonly jsonDb?: JsonDbService) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      const stored = await this.jsonDb.read<Activity>('activities', []);
      if (Array.isArray(stored)) this.items = [...stored];
    }
  }

  private persist(): void {
    if (this.jsonDb) this.jsonDb.write('activities', this.items).catch(() => {});
  }

  override findAll(objectiveId?: string): Activity[] {
    if (objectiveId) {
      return this.items.filter((act) => act.objectiveId === objectiveId);
    }
    return [...this.items];
  }

  findOne(id: string): Activity {
    return this.findById(id);
  }

  create(dto: CreateActivityDto, createdBy?: string, userRole?: string): Activity {
    if (userRole === 'ROLE_USUARIO') {
      throw new ForbiddenException('Los usuarios de equipo no tienen permisos para crear actividades.');
    }
    const unitBudget = Number(dto.unitBudget) || 0;
    const timesPerYear = dto.timesPerYear !== undefined ? Number(dto.timesPerYear) : 1;
    const totalBudget = this.calcBudget(unitBudget, timesPerYear, dto.monthlyBudget);
    const usedBudget = Math.max(0, Number(dto.usedBudget ?? dto.executedBudget ?? 0) || 0);
    const availableBudget = Math.max(0, totalBudget - usedBudget);
    const essentialArea = normalizeEssentialArea(dto.essentialArea);

    const candidateId = dto.id && !this.items.some((a) => a.id === dto.id) ? dto.id : randomUUID();

    const newActivity: Activity = {
      id: candidateId,
      objectiveId: dto.objectiveId,
      description: dto.description,
      status: dto.status || 'Pendiente',
      essentialArea,
      stage: normalizeStageForArea(essentialArea, dto.stage),
      areaLevel: dto.areaLevel,
      unitBudget,
      timesPerYear,
      totalBudget,
      usedBudget,
      availableBudget,
      monthlyBudget: dto.monthlyBudget,
      frequency: dto.frequency || 'Anual',
      startDate: dto.startDate,
      endDate: dto.endDate,
      responsible: dto.responsible,
      currentSituation: dto.currentSituation,
      shortTermGoal: dto.shortTermGoal,
      mediumTermGoal: dto.mediumTermGoal,
      longTermGoal: dto.longTermGoal,
      createdBy: createdBy || 'Líder',
      updatedBy: createdBy || 'Líder',
    };

    this.items.push(newActivity);
    this.persist();
    return newActivity;
  }

  update(id: string, dto: UpdateActivityDto, updatedBy?: string, userRole?: string): Activity {
    if (userRole === 'ROLE_USUARIO') {
      throw new ForbiddenException('Los usuarios de equipo solo pueden actualizar el estado de sus actividades.');
    }
    const activity = this.findById(id);
    const unitBudget = dto.unitBudget !== undefined ? Number(dto.unitBudget) : activity.unitBudget;
    const timesPerYear = dto.timesPerYear !== undefined ? Number(dto.timesPerYear) : activity.timesPerYear;
    const monthlyBudget = dto.monthlyBudget !== undefined ? dto.monthlyBudget : activity.monthlyBudget;
    const totalBudget = this.calcBudget(unitBudget, timesPerYear, monthlyBudget);
    const incomingUsed = dto.usedBudget ?? dto.executedBudget;
    const usedBudget = incomingUsed !== undefined ? Math.max(0, Number(incomingUsed) || 0) : (Number(activity.usedBudget) || 0);
    const availableBudget = Math.max(0, totalBudget - usedBudget);

    const targetArea = dto.essentialArea ? normalizeEssentialArea(dto.essentialArea) : activity.essentialArea;
    const patchData: Partial<Activity> = { ...dto };
    if (dto.essentialArea !== undefined) {
      patchData.essentialArea = targetArea;
    }
    if (dto.stage !== undefined) {
      patchData.stage = normalizeStageForArea(targetArea, dto.stage);
    }

    Object.assign(activity, patchData, {
      unitBudget,
      timesPerYear,
      totalBudget,
      usedBudget,
      availableBudget,
      monthlyBudget,
      updatedBy: updatedBy || activity.updatedBy,
    });
    this.persist();
    return activity;
  }

  updateStatus(id: string, status: string, userRole?: string, userName?: string): Activity {
    if (!ACTIVITY_STATUS_VALUES.includes(status as ActivityStatus)) {
      throw new BadRequestException(
        `Estado inválido '${status}'. Valores permitidos: ${ACTIVITY_STATUS_VALUES.join(', ')}.`,
      );
    }
    const activity = this.findById(id);
    if (userRole === 'ROLE_USUARIO') {
      const cleanResp = (activity.responsible || '').toLowerCase().trim();
      const cleanUser = (userName || '').toLowerCase().trim();
      if (!cleanResp || (!cleanResp.includes(cleanUser) && !cleanUser.includes(cleanResp))) {
        throw new ForbiddenException('Los usuarios de equipo solo pueden modificar el estado de sus actividades asignadas.');
      }
    }
    activity.status = status as ActivityStatus;
    activity.updatedBy = userName || activity.updatedBy;
    this.persist();
    return activity;
  }

  delete(id: string, userRole?: string): { success: boolean; message: string } {
    if (userRole === 'ROLE_USUARIO') {
      throw new ForbiddenException('Los usuarios de equipo no tienen permisos para eliminar actividades.');
    }
    this.removeById(id);
    this.persist();
    return { success: true, message: `Actividad ${id} eliminada exitosamente` };
  }

  private calcBudget(unit: number, times: number, monthly?: number[]): number {
    if (monthly && Array.isArray(monthly) && monthly.length > 0) {
      const sum = monthly.reduce((acc, m) => acc + (Number(m) || 0), 0);
      if (sum > 0) return sum;
    }
    return unit * times;
  }
}
