import { Injectable, BadRequestException, OnModuleInit, Optional } from '@nestjs/common';
import { Objective } from './entities/objective.entity';
import { CreateObjectiveDto, UpdateObjectiveDto } from './dto/create-objective.dto';
import { BaseInMemoryService } from '../common/services/base-in-memory.service';
import { JsonDbService } from '../common/db/json-db.service';
import { normalizeStageForArea } from '../common/validators/is-stage-consistent.validator';

@Injectable()
export class ObjectivesService extends BaseInMemoryService<Objective> implements OnModuleInit {
  protected readonly entityName = 'Objetivo';

  constructor(@Optional() private readonly jsonDb?: JsonDbService) {
    super();
    this.items = [
      {
        id: 'obj-wayuu-inv-1',
        teamId: 'team-wayuu',
        pillarId: 'investigacion',
        dynamicPosition: 1,
        title: 'Diagnóstico Socio-Espiritual de Comunidades y Castas',
        description: 'Mapeo territorial y caracterización etnográfica en la Alta Guajira.',
        essentialArea: 'Investigación',
        level: 'Nivel 1',
        stage: 'Contacto',
        mediumTermGoal: '10 comunidades cartografiadas',
        longTermGoal: 'Censo de clanes y autoridades tradicionales',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'obj-wayuu-inv-2',
        teamId: 'team-wayuu',
        pillarId: 'investigacion',
        dynamicPosition: 2,
        title: 'Inmersión Lingüística y Cosmovisión Wayuu',
        description: 'Estudio de narrativas orales y dialectos wayuunaiki.',
        essentialArea: 'Investigación',
        level: 'Nivel 2',
        stage: 'Contacto',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
  }

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      const stored = await this.jsonDb.read<Objective>('objectives', []);
      if (Array.isArray(stored)) this.items = [...stored];
    }
  }

  private persist(): void {
    if (this.jsonDb) this.jsonDb.write('objectives', this.items).catch(() => {});
  }

  findByTeamAndPillar(teamId: string, pillarId: string): Objective[] {
    return this.items
      .filter((o) => o.teamId === teamId && o.pillarId.toLowerCase() === pillarId.toLowerCase())
      .sort((a, b) => a.dynamicPosition - b.dynamicPosition);
  }

  create(dto: CreateObjectiveDto, createdBy?: string): Objective {
    const existing = this.findByTeamAndPillar(dto.teamId, dto.pillarId);
    if (existing.length >= 4) {
      throw new BadRequestException('Regla Ministerial: Toda fase admite como máximo 4 objetivos estratégicos.');
    }

    const nextPosition = existing.length + 1;
    const now = new Date().toISOString();
    const candidateId = dto.id && !this.items.some((o) => o.id === dto.id) ? dto.id : `obj-${Date.now()}`;
    const newObjective: Objective = {
      id: candidateId,
      teamId: dto.teamId,
      pillarId: dto.pillarId.toLowerCase(),
      dynamicPosition: nextPosition,
      title: dto.title,
      description: dto.description,
      essentialArea: dto.essentialArea,
      level: dto.level,
      stage: normalizeStageForArea(dto.essentialArea, dto.stage),
      shortTermGoal: dto.shortTermGoal,
      mediumTermGoal: dto.mediumTermGoal,
      longTermGoal: dto.longTermGoal,
      totalBudget: dto.totalBudget || 0,
      createdAt: now,
      updatedAt: now,
      createdBy: createdBy || 'Líder',
      updatedBy: createdBy || 'Líder',
    };

    this.items.push(newObjective);
    this.persist();
    return newObjective;
  }

  private resolveObjective(id: string): Objective {
    const direct = this.items.find((o) => o.id === id);
    if (direct) return direct;

    // Compatibilidad con IDs compuestos del frontend: team-<teamId>-phase-<pillarId>-obj-<pos>
    const match = /^team-(.+)-phase-([^-]+)-obj-(\d+)$/i.exec(id);
    if (match) {
      const [, teamId, pillarId, posStr] = match;
      const pos = Number(posStr);
      const byComposite = this.items.find(
        (o) =>
          o.teamId === teamId &&
          o.pillarId.toLowerCase() === pillarId.toLowerCase() &&
          o.dynamicPosition === pos,
      );
      if (byComposite) return byComposite;
    }

    return this.findById(id);
  }

  update(id: string, dto: UpdateObjectiveDto, updatedBy?: string): Objective {
    const obj = this.resolveObjective(id);
    const targetArea = dto.essentialArea || obj.essentialArea;
    const patchData: Partial<Objective> = { ...dto };
    if (dto.stage !== undefined) {
      patchData.stage = normalizeStageForArea(targetArea, dto.stage);
    }
    Object.assign(obj, patchData, { updatedAt: new Date().toISOString(), updatedBy });
    this.persist();
    return obj;
  }

  delete(id: string): { success: boolean; message: string } {
    const target = this.resolveObjective(id);
    const { teamId, pillarId } = target;
    this.removeById(target.id);
    this.recalculatePositions(teamId, pillarId);
    this.persist();
    return { success: true, message: `Objetivo ${target.id} eliminado y numeración recalculada.` };
  }

  private recalculatePositions(teamId: string, pillarId: string): void {
    const remaining = this.findByTeamAndPillar(teamId, pillarId);
    remaining.forEach((obj, idx) => {
      obj.dynamicPosition = idx + 1;
      obj.updatedAt = new Date().toISOString();
    });
  }
}
