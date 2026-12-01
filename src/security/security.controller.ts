import { Controller, Get, Put, Post, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { SecurityService } from './security.service';
import { UpdateSecurityMatrixDto } from './dto/update-security-matrix.dto';

@Controller('security')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SecurityController {
  constructor(private readonly securityService: SecurityService) {}

  @Get('matrix')
  getMatrix() {
    return {
      matrix: this.securityService.getMatrix(),
      roles: this.securityService.getRoles(),
    };
  }

  @Put('matrix')
  @Roles(UserRole.ROLE_NACIONAL)
  async updateMatrix(@Body() dto: UpdateSecurityMatrixDto) {
    const matrix = await this.securityService.updateMatrix(dto.matrix);
    return {
      success: true,
      matrix,
    };
  }

  @Post('users/sync')
  @Roles(UserRole.ROLE_NACIONAL)
  async syncUsers(@Body('users') users: any[]) {
    const res = await this.securityService.syncUsers(users);
    return {
      success: true,
      savedCount: res.savedCount,
    };
  }
}
