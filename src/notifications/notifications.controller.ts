import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { NotificationsService } from './notifications.service';
import { CriticalAlertEmailDto, EmitNotificationDto, TeamWelcomeEmailDto } from './domain/notification.types';

@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  getNotifications(@Query('email') email?: string, @Query('teamId') teamId?: string) {
    return this.notificationsService.getNotifications({ email, teamId });
  }

  @Patch(':id/read')
  markAsRead(@Param('id') id: string) {
    return this.notificationsService.markAsRead(id);
  }

  @Post('mark-all-read')
  markAllAsRead(@Body('email') email?: string, @Body('teamId') teamId?: string) {
    return this.notificationsService.markAllAsRead({ email, teamId });
  }

  @Post('emit')
  emitNotification(@Body() dto: EmitNotificationDto) {
    return this.notificationsService.emitNotification(dto);
  }

  @Post('team-created')
  @Roles(UserRole.ROLE_NACIONAL)
  notifyTeamCreated(@Body() dto: {
    teamName: string; ethnicity: string; location: string; leader: string;
    leaderEmail: string; accessPin: string; totalBudget: number;
    membersWithAccounts?: Array<{ fullName: string; email: string; roleInTeam?: string }>;
  }) {
    return this.notificationsService.notifyTeamCreated(dto);
  }

  @Post('team-deleted')
  @Roles(UserRole.ROLE_NACIONAL)
  notifyTeamDeleted(@Body() dto: { teamName: string; leaderName: string; deletedBy: string }) {
    return this.notificationsService.notifyTeamDeleted(dto);
  }

  @Post('role-changed')
  @Roles(UserRole.ROLE_NACIONAL)
  notifyRoleChanged(@Body() dto: { fullName: string; email: string; newRoleName: string; teamName?: string; performedBy?: string }) {
    return this.notificationsService.notifyRoleChange(dto);
  }

  @Post('note-agenda')
  notifyNoteAgenda(@Body() dto: { teamId: string; teamName: string; title: string; detail: string; targetEmail?: string; isImportant?: boolean }) {
    return this.notificationsService.notifyNoteOrAgenda(dto);
  }

  @Post('welcome-team')
  @Roles(UserRole.ROLE_NACIONAL)
  sendTeamWelcome(@Body() dto: TeamWelcomeEmailDto) {
    return this.notificationsService.sendTeamWelcomeEmail(dto);
  }

  @Post('critical-alert')
  sendCriticalAlert(@Body() dto: CriticalAlertEmailDto) {
    return this.notificationsService.sendCriticalAlertEmail(dto);
  }

  @Post('trigger-audit')
  @Roles(UserRole.ROLE_NACIONAL)
  triggerAudit() {
    return this.notificationsService.runAudit();
  }

  @Post('trigger-backup')
  @Roles(UserRole.ROLE_NACIONAL)
  triggerManualBackup(@Req() req: any, @Body('to') to?: string) {
    const requestedBy = req?.user?.email || 'Coordinador Nacional';
    return this.notificationsService.triggerManualBackup(requestedBy, to);
  }

  @Get('mail-status')
  @Roles(UserRole.ROLE_NACIONAL)
  getMailStatus() {
    return this.notificationsService.getMailStatus();
  }

  @Post('test-mail')
  @Roles(UserRole.ROLE_NACIONAL)
  testMail(@Body('to') to: string) {
    const targetEmail = to || 'director@misincol.org';
    return this.notificationsService.sendTestEmail(targetEmail);
  }
}
