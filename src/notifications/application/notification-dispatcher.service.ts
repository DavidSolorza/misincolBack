import { Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InAppNotification, EmitNotificationDto } from '../domain/notification.types';
import { NotificationStorageService } from '../infrastructure/notification-storage.service';
import { MailTransportService } from '../infrastructure/mail-transport.service';
import { buildNotificationAlertEmailHtml } from '../infrastructure/templates/notification-alert.template';
import { buildCoordinatorTeamCreatedHtml } from '../infrastructure/templates/coordinator-team-created.template';
import { buildLeaderWelcomeCredentialsHtml } from '../infrastructure/templates/leader-welcome-credentials.template';
import { buildMemberWelcomeCredentialsHtml } from '../infrastructure/templates/member-welcome-credentials.template';
import { buildTeamDeletedHtml } from '../infrastructure/templates/team-deleted.template';

@Injectable()
export class NotificationDispatcherService {
  private readonly logger = new Logger(NotificationDispatcherService.name);
  private readonly recentEvents = new Map<string, number>();

  constructor(
    private readonly storage: NotificationStorageService,
    @Optional() private readonly mailTransport?: MailTransportService,
  ) {}

  private getAdminEmail(): string {
    const admin = process.env.ADMIN_EMAIL?.trim();
    if (admin && admin.includes('@')) return admin;
    const mailUser = process.env.MAIL_USER?.trim();
    return mailUser && mailUser.includes('@') ? mailUser : 'director@misincol.org';
  }

  private isDuplicateEvent(key: string, ttlMs = 15000): boolean {
    const now = Date.now();
    const prev = this.recentEvents.get(key);
    if (prev && now - prev < ttlMs) return true;
    this.recentEvents.set(key, now);
    return false;
  }

  async dispatch(dto: EmitNotificationDto): Promise<InAppNotification> {
    const rawTarget = dto.targetUserEmail?.trim().toLowerCase();
    const validEmail = rawTarget && rawTarget.includes('@') ? rawTarget : undefined;
    const metadata = { ...(dto.metadata || {}), ...(rawTarget && !validEmail ? { responsibleName: dto.targetUserEmail } : {}) };
    const notification: InAppNotification = {
      id: randomUUID(), category: dto.category, severity: dto.severity || 'INFO',
      title: dto.title, message: dto.message, targetUserEmail: validEmail,
      targetRole: dto.targetRole, teamId: dto.teamId, teamName: dto.teamName,
      isRead: false, metadata, createdAt: new Date().toISOString(),
    };
    await this.storage.append(notification);
    this.logger.log(`[NOTIFICACIÓN EMITIDA] [${notification.category}] ${notification.title}`);

    const shouldEmail = Boolean(dto.sendEmail || dto.category === 'SECURITY' || dto.severity === 'CRITICAL');
    const targetEmail = validEmail || (shouldEmail ? this.getAdminEmail() : undefined);
    if (shouldEmail && targetEmail && this.mailTransport) {
      await this.mailTransport.send({
        to: targetEmail, subject: `Misincol PDM [${notification.category}] - ${notification.title}`,
        html: buildNotificationAlertEmailHtml(notification),
      }).catch((e) => this.logger.warn(`Error enviando correo: ${e.message}`));
    }
    return notification;
  }

  async notifyUserCreated(p: {
    fullName: string; email: string; password: string; roleName: string; teamName?: string; ethnicity?: string; location?: string;
  }): Promise<InAppNotification | null> {
    const cleanEmail = p.email?.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || this.isDuplicateEvent(`welcome-user:${cleanEmail}`)) return null;
    const notif = await this.dispatch({
      category: 'SYSTEM', severity: 'INFO', title: `Usuario Creado: ${p.fullName}`,
      message: `Se creó la cuenta de ${p.fullName} (${p.roleName}) y se enviaron sus credenciales y guía de uso a ${cleanEmail}.`,
      targetUserEmail: cleanEmail, teamName: p.teamName, sendEmail: false,
    });
    if (this.mailTransport) {
      await this.mailTransport.send({
        to: cleanEmail, subject: `Bienvenido(a) a Misincol - Credenciales y Guía de Uso (${p.roleName})`,
        html: buildMemberWelcomeCredentialsHtml({
          memberName: p.fullName, memberEmail: cleanEmail, memberRole: p.roleName,
          teamName: p.teamName || 'Plataforma Nacional Misincol', ethnicity: p.ethnicity || 'Institucional',
          location: p.location || 'Colombia', accessPin: p.password,
        }),
      }).catch((e) => this.logger.warn(`Error enviando bienvenida a ${cleanEmail}: ${e.message}`));
    }
    return notif;
  }

  async notifyTeamCreated(p: {
    teamName: string; ethnicity: string; location: string; leader: string;
    leaderEmail: string; accessPin: string; totalBudget: number;
    membersWithAccounts?: Array<{ fullName: string; email: string; roleInTeam?: string }>;
  }): Promise<InAppNotification | null> {
    if (this.isDuplicateEvent(`team-created:${p.teamName?.toLowerCase().trim()}`)) return null;
    const notif = await this.dispatch({
      category: 'SYSTEM', severity: 'INFO', title: `Despliegue Territorial: ${p.teamName}`,
      message: `Nueva misión ${p.teamName} creada bajo el liderazgo de ${p.leader}. Credenciales y manual enviados.`,
      teamName: p.teamName, sendEmail: false,
    });
    if (this.mailTransport) {
      await this.mailTransport.send({
        to: this.getAdminEmail(), subject: `Misincol - Alta y Despliegue de Misión: ${p.teamName}`,
        html: buildCoordinatorTeamCreatedHtml(p),
      }).catch((e) => this.logger.warn(`Error enviando correo a coordinador: ${e.message}`));

      const lEmail = p.leaderEmail?.trim().toLowerCase();
      if (lEmail && lEmail.includes('@') && !this.isDuplicateEvent(`welcome-user:${lEmail}`)) {
        await this.mailTransport.send({
          to: lEmail, subject: `Bienvenido a Misincol - Credenciales y Guía de Uso: ${p.teamName}`,
          html: buildLeaderWelcomeCredentialsHtml(p),
        }).catch((e) => this.logger.warn(`Error enviando correo a líder: ${e.message}`));
      }
      for (const m of p.membersWithAccounts || []) {
        const mEmail = m.email?.trim().toLowerCase();
        if (mEmail && mEmail.includes('@') && mEmail !== lEmail && !this.isDuplicateEvent(`welcome-user:${mEmail}`)) {
          await this.mailTransport.send({
            to: mEmail, subject: `Bienvenido(a) a Misincol - Credenciales y Guía de Uso: ${p.teamName}`,
            html: buildMemberWelcomeCredentialsHtml({
              memberName: m.fullName, memberEmail: mEmail, memberRole: m.roleInTeam,
              teamName: p.teamName, ethnicity: p.ethnicity, location: p.location, accessPin: p.accessPin,
            }),
          }).catch((e) => this.logger.warn(`Error enviando correo a integrante ${mEmail}: ${e.message}`));
        }
      }
    }
    return notif;
  }

  async notifyTeamDeleted(p: { teamName: string; leaderName: string; deletedBy: string }): Promise<InAppNotification | null> {
    if (this.isDuplicateEvent(`team-deleted:${p.teamName?.toLowerCase().trim()}`)) return null;
    const notif = await this.dispatch({
      category: 'SECURITY', severity: 'WARNING', title: `Misión Eliminada: ${p.teamName}`,
      message: `La misión ${p.teamName} ha sido dada de baja del sistema por ${p.deletedBy}.`,
      teamName: p.teamName, sendEmail: false,
    });
    if (this.mailTransport) {
      await this.mailTransport.send({
        to: this.getAdminEmail(), subject: `Misincol - Notificación de Baja Territorial: ${p.teamName}`,
        html: buildTeamDeletedHtml({ ...p, deletedAt: new Date().toLocaleString('es-CO') }),
      }).catch((e) => this.logger.warn(`Error enviando correo de baja: ${e.message}`));
    }
    return notif;
  }

  async notifyRoleChange(p: { fullName: string; email: string; newRoleName: string; teamName?: string; performedBy?: string }): Promise<InAppNotification> {
    return this.dispatch({
      category: 'SECURITY', severity: 'WARNING', title: 'Actualización de Rol de Acceso',
      message: `El rol de "${p.fullName}" ha sido establecido en "${p.newRoleName}".`,
      targetUserEmail: p.email, teamName: p.teamName, sendEmail: true,
      metadata: { newRole: p.newRoleName, by: p.performedBy || 'Dirección Nacional' },
    });
  }

  async notifyNoteOrAgenda(p: { teamId: string; teamName: string; title: string; detail: string; targetEmail?: string; isImportant?: boolean }): Promise<InAppNotification> {
    return this.dispatch({
      category: 'NOTES_AGENDA', severity: p.isImportant ? 'WARNING' : 'INFO',
      title: `Nota / Agenda: ${p.title}`, message: p.detail, teamId: p.teamId, teamName: p.teamName,
      targetUserEmail: p.targetEmail, sendEmail: !!p.isImportant, metadata: { isImportant: !!p.isImportant },
    });
  }
}
