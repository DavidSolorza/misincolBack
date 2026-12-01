import { Global, Module } from '@nestjs/common';
import { JsonDbService } from './json-db.service';
import { PostgresDbService } from './postgres-db.service';

@Global()
@Module({
  providers: [PostgresDbService, JsonDbService],
  exports: [PostgresDbService, JsonDbService],
})
export class JsonDbModule {}
