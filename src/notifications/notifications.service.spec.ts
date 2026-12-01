import { describe, it, expect, beforeEach } from 'vitest';
import { NotificationsService } from './notifications.service';
import { NotificationStorageService } from './infrastructure/notification-storage.service';
import { NotificationDispatcherService } from './application/notification-dispatcher.service';
import { MailTransportService } from './infrastructure/mail-transport.service';
import { TeamsService } from '../teams/teams.service';
import { UsersService } from '../users/users.service';
import { WorkflowService } from '../workflow/workflow.service';
import { UserRole } from '../common/enums/user-role.enum';

describe('NotificationsService (Layered Notification & Delivery Tests)', () => {
  let service: NotificationsService;
  let transport: MailTransportService;
  let storage: NotificationStorageService;
  let dispatcher: NotificationDispatcherService;

  beforeEach(async () => {
    delete process.env.MAIL_USER;
    delete process.env.MAIL_PASS;
    transport = new MailTransportService();
    storage = new NotificationStorageService();
    await storage.onModuleInit();
    dispatcher = new NotificationDispatcherService(storage, transport);
    const mockActivities: any = {
      findAll: () => [
        {
          id: 'act-overdue-1',
          objectiveId: 'obj-pastos-ent-1',
          description: 'Taller vencido de prueba',
          status: 'En Proceso',
          endDate: '2026-01-15',
          responsible: 'Hugo Solorza',
        },
      ],
    };
    const mockObjectives: any = {
      findAll: () => [{ id: 'obj-pastos-ent-1', teamId: 'team-pastos' }],
    };
    const mockReports: any = { findAll: () => [] };
    const mockTeams: any = {
      findAll: () => [
        {
          id: 'team-pastos',
          name: 'Misión Pastos - Cumbal',
          members: [{ fullName: 'Hugo Solorza', contactInfo: 'pastos@misincol.org' }],
        },
      ],
    };
    service = new NotificationsService(mockActivities, mockReports, mockTeams, storage, dispatcher, transport, mockObjectives);
  });

  it('debe emitir notificación de cambio de rol y listar en bandeja', async () => {
    const notif = await service.emitNotification({
      category: 'SECURITY',
      severity: 'WARNING',
      title: 'Cambio de Rol Pastoral',
      message: 'Se ha asignado el rol Coordinador a Hugo',
      targetUserEmail: 'hugo@misincol.org',
    });

    expect(notif.id).toBeDefined();
    expect(notif.category).toBe('SECURITY');
    expect(notif.isRead).toBe(false);

    const res = await service.getNotifications({ email: 'hugo@misincol.org' });
    expect(res.list.length).toBeGreaterThanOrEqual(1);
    expect(res.unreadCount).toBeGreaterThanOrEqual(1);
  });

  it('debe emitir notificación de nota y agenda territorial', async () => {
    const notif = await service.emitNotification({
      category: 'NOTES_AGENDA',
      severity: 'INFO',
      title: 'Nota de Misión Cumbal',
      message: 'Motivo de oración por familias locales',
      teamId: 'team-pastos',
    });

    expect(notif.category).toBe('NOTES_AGENDA');
    const res = await service.getNotifications({ teamId: 'team-pastos' });
    expect(res.list.some((n) => n.id === notif.id)).toBe(true);
  });

  it('debe marcar una notificación individual y todas como leídas', async () => {
    const notif = await service.emitNotification({
      category: 'SYSTEM',
      title: 'Alerta del Sistema',
      message: 'Mantenimiento preventivo',
    });

    expect(notif.isRead).toBe(false);
    const marked = await service.markAsRead(notif.id);
    expect(marked).toBe(true);

    const count = await service.markAllAsRead();
    expect(count).toBeGreaterThanOrEqual(0);
  });

  it('debe despachar correo de bienvenida al equipo en modo seguro', async () => {
    const result = await service.sendTeamWelcomeEmail({
      teamName: 'Misión Embera',
      leaderName: 'Pr. Arias',
      leaderEmail: 'arias@misincol.org',
      accessPin: 'embera2026',
    });
    expect(result.success).toBe(true);
    expect(result.simulated).toBe(true);
  });

  it('debe auditar actividades vencidas, resolver el correo del miembro y deduplicar en el mismo día', async () => {
    const firstRun = await service.runAudit();
    expect(firstRun.generated).toBe(1);
    expect(firstRun.alerts[0].targetUserEmail).toBe('pastos@misincol.org');
    expect(firstRun.alerts[0].teamId).toBe('team-pastos');

    const secondRun = await service.runAudit();
    expect(secondRun.generated).toBe(0);
  });

  it('debe emitir notificaciones automáticas al crear/eliminar equipo, cambiar rol y gestionar solicitudes de cambio', async () => {
    const usersService = new UsersService(undefined, dispatcher);
    const teamsService = new TeamsService(undefined, usersService, dispatcher);
    const workflowService = new WorkflowService(undefined, dispatcher);

    const team = teamsService.create({
      name: 'Misión Ticuna',
      location: 'Leticia',
      population: 12000,
      evangelicaCongregations: 3,
      evangelicalsCount: 250,
      leader: 'Pr. Roberto',
      leaderEmail: 'roberto@misincol.org',
      accessPin: 'ticuna2026',
      totalBudget: 8000000,
    });

    const user = usersService.findByEmail('roberto@misincol.org');
    expect(user).toBeDefined();
    usersService.updateRole(user!.id, UserRole.ROLE_NACIONAL, 'director@misincol.org');

    const req = workflowService.createChangeRequest(
      {
        teamId: team.id,
        entityType: 'ACTIVITY',
        action: 'CREATE',
        proposedData: { description: 'Brigada fluvial' },
        reason: 'Urgencia comunitaria',
      },
      'roberto@misincol.org',
    );
    workflowService.approveChangeRequest(req.id, 'director@misincol.org');
    teamsService.delete(team.id, 'director@misincol.org');

    const allNotifs = await service.getNotifications();
    expect(allNotifs.list.some((n) => n.title.includes('Misión Ticuna'))).toBe(true);
    expect(allNotifs.list.some((n) => n.title.includes('Actualización de Rol'))).toBe(true);
    expect(allNotifs.list.some((n) => n.title.includes('Solicitud de Cambio Aprobada'))).toBe(true);
  });
});
