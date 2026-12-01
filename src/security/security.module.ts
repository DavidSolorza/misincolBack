import { forwardRef, Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';

@Module({
  imports: [forwardRef(() => UsersModule)],
  controllers: [SecurityController],
  providers: [SecurityService],
  exports: [SecurityService],
})
export class SecurityModule {}

