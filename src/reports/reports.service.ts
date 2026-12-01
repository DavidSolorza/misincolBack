import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { FieldReport } from './entities/field-report.entity';
import { CreateFieldReportDto, UpdateFieldReportDto } from './dto/create-field-report.dto';
import { BaseInMemoryService } from '../common/services/base-in-memory.service';
import { JsonDbService } from '../common/db/json-db.service';

@Injectable()
export class ReportsService extends BaseInMemoryService<FieldReport> implements OnModuleInit {
  protected readonly entityName = 'Informe de campo';

  constructor(@Optional() private readonly jsonDb?: JsonDbService) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      const stored = await this.jsonDb.read<FieldReport>('reports', []);
      if (Array.isArray(stored)) this.items = [...stored];
    }
  }

  private persist(): void {
    if (this.jsonDb) this.jsonDb.write('reports', this.items).catch(() => {});
  }

  override findAll(teamId?: string, year?: number): FieldReport[] {
    let result = [...this.items];
    if (teamId) result = result.filter((rep) => rep.teamId === teamId);
    if (year) result = result.filter((rep) => rep.year === Number(year));
    return result;
  }

  findOne(id: string): FieldReport {
    return this.findById(id);
  }

  create(dto: CreateFieldReportDto): FieldReport {
    const now = new Date().toISOString();
    const newReport: FieldReport = {
      id: randomUUID(),
      teamId: dto.teamId,
      year: Number(dto.year),
      firstTimeContacts: dto.firstTimeContacts || 0,
      interestedPeople: dto.interestedPeople || 0,
      heardGospel: dto.heardGospel || 0,
      seekingGodPeople: dto.seekingGodPeople || 0,
      gospelResponseOpportunities: dto.gospelResponseOpportunities || 0,
      believersCount: dto.believersCount || 0,
      baptizedCount: dto.baptizedCount || 0,
      activeBibleStudies: dto.activeBibleStudies || 0,
      personalMentorships: dto.personalMentorships || 0,
      newGroupsMeetingInYear: dto.newGroupsMeetingInYear || 0,
      churchPerspectiveGroups: dto.churchPerspectiveGroups || 0,
      finalChurchesCount: dto.finalChurchesCount || 0,
      churchGenerations: dto.churchGenerations || 0,
      ministerialTrainingCount: dto.ministerialTrainingCount || 0,
      ministerialTrainingOtherAreas: (dto.ministerialTrainingOtherAreas ?? dto.otherTrainingAreas ?? '').trim(),
      createdAt: now,
      updatedAt: now,
    };

    this.items.push(newReport);
    this.persist();
    return newReport;
  }

  update(id: string, dto: UpdateFieldReportDto): FieldReport {
    const report = this.findById(id);
    const otherAreas = dto.ministerialTrainingOtherAreas ?? dto.otherTrainingAreas;
    const { otherTrainingAreas, ...rest } = dto;
    Object.assign(
      report,
      rest,
      otherAreas !== undefined ? { ministerialTrainingOtherAreas: otherAreas.trim() } : {},
      { updatedAt: new Date().toISOString() },
    );
    this.persist();
    return report;
  }

  delete(id: string): { success: boolean; message: string } {
    this.removeById(id);
    this.persist();
    return { success: true, message: `Informe ${id} eliminado` };
  }

  async buildFullBackupSnapshot() {
    const generatedAt = new Date().toISOString();
    const [teams, rawUsers, objectives, activities, reports, notifications, audit, securityMatrix, workflowPlans, workflowRequests] =
      this.jsonDb
        ? await Promise.all([
            this.jsonDb.read<any>('teams', []),
            this.jsonDb.read<any>('users', []),
            this.jsonDb.read<any>('objectives', []),
            this.jsonDb.read<any>('activities', []),
            this.jsonDb.read<any>('reports', this.items),
            this.jsonDb.read<any>('notifications', []),
            this.jsonDb.read<any>('audit', []),
            this.jsonDb.readObject<Record<string, any>>('security-matrix', {}),
            this.jsonDb.read<any>('workflow-plans', []),
            this.jsonDb.read<any>('workflow-requests', []),
          ])
        : [[], [], [], [], this.items, [], [], {}, [], []];

    const users = (rawUsers || []).map(({ passwordHash, ...safe }: any) => safe);
    const collections = {
      teams,
      users,
      objectives,
      activities,
      reports,
      notifications,
      audit,
      securityMatrix,
      workflowPlans,
      workflowRequests,
    };
    const counts = {
      teams: teams.length,
      users: users.length,
      objectives: objectives.length,
      activities: activities.length,
      reports: reports.length,
      notifications: notifications.length,
      audit: audit.length,
    };

    return {
      backupType: 'MASS_BACKUP_JSON',
      generatedAt,
      filename: `respaldo_misincol_${generatedAt.replace(/[:.]/g, '-')}.json`,
      counts,
      totalRecords: Object.values(counts).reduce((a, b) => a + b, 0),
      collections,
      data: reports,
    };
  }

  async exportBackupJson() {
    return this.buildFullBackupSnapshot();
  }

  async triggerManualBackup(requestedBy = 'Coordinador Nacional') {
    const snapshot = await this.buildFullBackupSnapshot();
    const backupsDir = path.resolve(process.cwd(), 'data', 'backups');
    let savedPath: string | null = null;
    try {
      if (!fs.existsSync(backupsDir)) {
        fs.mkdirSync(backupsDir, { recursive: true });
      }
      const targetFile = path.join(backupsDir, snapshot.filename);
      await fs.promises.writeFile(targetFile, JSON.stringify(snapshot, null, 2), 'utf-8');
      savedPath = targetFile;
    } catch {
      savedPath = null;
    }
    return {
      success: true,
      requestedBy,
      savedOnServer: Boolean(savedPath),
      ...snapshot,
    };
  }

  exportBackupExcel() {
    return {
      backupType: 'MASS_BACKUP_EXCEL',
      generatedAt: new Date().toISOString(),
      filename: `respaldo_general_pdm_${Date.now()}.xlsx`,
      totalRecords: this.items.length,
      data: this.items,
    };
  }

  exportToExcel(teamId: string, year?: number) {
    const reports = this.findAll(teamId, year);
    return {
      format: 'excel',
      teamId,
      year: year || 'Todos',
      generatedAt: new Date().toISOString(),
      data: reports,
      filename: `informe_campo_${teamId}_${Date.now()}.xlsx`,
    };
  }

  exportToPdf(teamId: string, year?: number) {
    const reports = this.findAll(teamId, year);
    return {
      format: 'pdf',
      teamId,
      year: year || 'Todos',
      generatedAt: new Date().toISOString(),
      data: reports,
      filename: `informe_campo_${teamId}_${Date.now()}.pdf`,
    };
  }
}
