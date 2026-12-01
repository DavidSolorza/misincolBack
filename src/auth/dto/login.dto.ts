import { IsOptional, IsString } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsOptional()
  identifier?: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  pin?: string;

  @IsString()
  @IsOptional()
  password?: string;

  /** Opcional: equipo con el que el coordinador desea ingresar como líder (si lidera varios). */
  @IsString()
  @IsOptional()
  teamId?: string;
}
