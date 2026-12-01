import { Controller, Get, Optional } from '@nestjs/common';
import { PostgresDbService } from './common/db/postgres-db.service';
import { NotificationsService } from './notifications/notifications.service';

@Controller()
export class AppController {
  constructor(
    @Optional() private readonly pgDb?: PostgresDbService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  @Get()
  getApiStatus() {
    return {
      success: true,
      status: 'ONLINE',
      app: 'MISINCOL PDM Backend API',
      version: '2026.4.0',
      timestamp: new Date().toISOString(),
      database: this.pgDb?.getStatus() || { connected: false, engine: 'In-Memory/JSON' },
      mail: this.notificationsService?.getMailStatus() || { configured: false, mode: 'SIMULACION_SEGURA' },
      availableModules: [
        '/api/health',
        '/api/auth/login',
        '/api/users',
        '/api/teams',
        '/api/objectives',
        '/api/activities',
        '/api/reports',
        '/api/change-requests',
        '/api/notifications',
        '/api/security/matrix',
        '/api/audit/logs',
      ],
    };
  }

  @Get('health')
  getHealth() {
    return this.getApiStatus();
  }
}
