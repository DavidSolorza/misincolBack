import { BadRequestException, Injectable, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { JsonDbService } from '../common/db/json-db.service';
import { NotificationDispatcherService } from '../notifications/application/notification-dispatcher.service';
import { CreateChangeRequestDto } from './dto/create-change-request.dto';
import { ChangeRequest } from './entities/change-request.entity';
import { PlanStatus } from './entities/plan-status.entity';

@Injectable()
export class WorkflowService implements OnModuleInit {
  private planStatuses: PlanStatus[] = [];
  private changeRequests: ChangeRequest[] = [];

  constructor(
    @Optional() private readonly jsonDb?: JsonDbService,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.jsonDb) {
      this.planStatuses = await this.jsonDb.read<PlanStatus>('workflow-plans', []);
      this.changeRequests = await this.jsonDb.read<ChangeRequest>('workflow-requests', []);
    }
  }

  private persist(): void {
    if (this.jsonDb) {
      this.jsonDb.write('workflow-plans', this.planStatuses).catch(() => {});
      this.jsonDb.write('workflow-requests', this.changeRequests).catch(() => {});
    }
  }

  getPlanStatus(teamId: string, year: number = 2026): PlanStatus {
    let status = this.planStatuses.find((p) => p.teamId === teamId && p.year === year);
    if (!status) {
      status = { teamId, year, status: 'DRAFT', isLocked: false, updatedAt: new Date().toISOString() };
      this.planStatuses.push(status);
      this.persist();
    }
    return status;
  }

  isTeamLocked(teamId: string, year: number = 2026): boolean {
    return this.getPlanStatus(teamId, year).isLocked;
  }

  finishPlan(teamId: string, userEmail: string, year: number = 2026): PlanStatus {
    const status = this.getPlanStatus(teamId, year);
    status.status = 'FINISHED';
    status.isLocked = true;
    status.lockedAt = new Date().toISOString();
    status.lockedBy = userEmail;
    status.updatedAt = new Date().toISOString();
    this.persist();

    this.notificationDispatcher?.dispatch({
      category: 'SYSTEM', severity: 'SUCCESS', title: `Plan Anual ${year} Finalizado`,
      message: `El plan de la misión (${teamId}) ha sido cerrado y bloqueado oficialmente por ${userEmail}.`,
      teamId, sendEmail: true,
    }).catch(() => {});
    return status;
  }

  reopenPlan(teamId: string, userEmail: string, year: number = 2026): PlanStatus {
    const status = this.getPlanStatus(teamId, year);
    status.status = 'DRAFT';
    status.isLocked = false;
    status.updatedAt = new Date().toISOString();
    this.persist();

    this.notificationDispatcher?.dispatch({
      category: 'SYSTEM', severity: 'WARNING', title: `Plan Anual ${year} Reabierto`,
      message: `La Coordinación Nacional (${userEmail}) ha reabierto la edición del PDM para ${teamId}.`,
      teamId, sendEmail: true,
    }).catch(() => {});
    return status;
  }

  createChangeRequest(dto: CreateChangeRequestDto, userEmail: string): ChangeRequest {
    const newReq: ChangeRequest = {
      id: randomUUID(), teamId: dto.teamId, entityType: dto.entityType, entityId: dto.entityId,
      action: dto.action, proposedData: dto.proposedData, reason: dto.reason,
      status: 'PENDING', requestedBy: userEmail, createdAt: new Date().toISOString(),
    };
    this.changeRequests.push(newReq);
    this.persist();

    this.notificationDispatcher?.dispatch({
      category: 'PDM_CRITICAL', severity: 'WARNING', title: `Solicitud de Cambio PDM (${dto.action})`,
      message: `${userEmail} solicitó ${dto.action} sobre ${dto.entityType} en ${dto.teamId}. Motivo: ${dto.reason}`,
      teamId: dto.teamId, sendEmail: true,
    }).catch(() => {});
    return newReq;
  }

  findAllChangeRequests(status?: 'PENDING' | 'APPROVED' | 'REJECTED', teamId?: string): ChangeRequest[] {
    let list = [...this.changeRequests];
    if (status) list = list.filter((r) => r.status === status);
    if (teamId) list = list.filter((r) => r.teamId === teamId);
    return list;
  }

  approveChangeRequest(id: string, reviewerEmail: string): ChangeRequest {
    const request = this.changeRequests.find((r) => r.id === id);
    if (!request) throw new NotFoundException(`Solicitud ${id} no encontrada`);
    if (request.status !== 'PENDING') throw new BadRequestException(`La solicitud ya fue resuelta como ${request.status}`);
    request.status = 'APPROVED';
    request.resolvedBy = reviewerEmail;
    request.resolvedAt = new Date().toISOString();
    this.persist();

    this.notificationDispatcher?.dispatch({
      category: 'PDM_CRITICAL', severity: 'SUCCESS', title: 'Solicitud de Cambio Aprobada',
      message: `Su solicitud de cambio (${request.action} en ${request.entityType}) fue aprobada por ${reviewerEmail}.`,
      targetUserEmail: request.requestedBy, teamId: request.teamId, sendEmail: true,
    }).catch(() => {});
    return request;
  }

  rejectChangeRequest(id: string, rejectionReason: string, reviewerEmail: string): ChangeRequest {
    const request = this.changeRequests.find((r) => r.id === id);
    if (!request) throw new NotFoundException(`Solicitud ${id} no encontrada`);
    if (request.status !== 'PENDING') throw new BadRequestException(`La solicitud ya fue resuelta como ${request.status}`);
    request.status = 'REJECTED';
    request.rejectionReason = rejectionReason;
    request.resolvedBy = reviewerEmail;
    request.resolvedAt = new Date().toISOString();
    this.persist();

    this.notificationDispatcher?.dispatch({
      category: 'PDM_CRITICAL', severity: 'WARNING', title: 'Solicitud de Cambio Rechazada',
      message: `Su solicitud de cambio fue rechazada por ${reviewerEmail}. Motivo: ${rejectionReason}`,
      targetUserEmail: request.requestedBy, teamId: request.teamId, sendEmail: true,
    }).catch(() => {});
    return request;
  }
}
