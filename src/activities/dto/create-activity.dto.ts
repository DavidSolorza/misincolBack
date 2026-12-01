import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ESSENTIAL_AREA_VALUES, IsStageConsistentWithArea } from '../../common/validators/is-stage-consistent.validator';
import { ActivityStatus } from '../entities/activity.entity';

export const ACTIVITY_STATUS_VALUES: ActivityStatus[] = ['Pendiente', 'Iniciado', 'En Proceso', 'Completado'];

export class CreateActivityDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  objectiveId: string;

  @IsString()
  @IsNotEmpty({ message: 'La descripción de la actividad es obligatoria' })
  description: string;

  @IsEnum(ACTIVITY_STATUS_VALUES)
  @IsOptional()
  status?: ActivityStatus;

  @IsEnum(ESSENTIAL_AREA_VALUES)
  @IsNotEmpty()
  essentialArea: string;

  @IsString()
  @IsNotEmpty()
  @IsStageConsistentWithArea()
  stage: string;

  @IsString()
  @IsOptional()
  areaLevel?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  unitBudget?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  timesPerYear?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  usedBudget?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  executedBudget?: number;

  @IsArray()
  @IsOptional()
  monthlyBudget?: number[];

  @IsString()
  @IsOptional()
  frequency?: string;

  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  @IsString()
  @IsNotEmpty({ message: 'El responsable de la actividad es obligatorio' })
  responsible: string;

  @IsString()
  @IsOptional()
  currentSituation?: string;

  @IsString()
  @IsOptional()
  shortTermGoal?: string;

  @IsString()
  @IsOptional()
  mediumTermGoal?: string;

  @IsString()
  @IsOptional()
  longTermGoal?: string;
}

export class UpdateActivityDto {
  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(ACTIVITY_STATUS_VALUES)
  @IsOptional()
  status?: ActivityStatus;

  @IsEnum(ESSENTIAL_AREA_VALUES)
  @IsOptional()
  essentialArea?: string;

  @IsString()
  @IsOptional()
  @IsStageConsistentWithArea()
  stage?: string;

  @IsString()
  @IsOptional()
  areaLevel?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  unitBudget?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  timesPerYear?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  usedBudget?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  executedBudget?: number;

  @IsArray()
  @IsOptional()
  monthlyBudget?: number[];

  @IsString()
  @IsOptional()
  frequency?: string;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsString()
  @IsOptional()
  responsible?: string;

  @IsString()
  @IsOptional()
  currentSituation?: string;

  @IsString()
  @IsOptional()
  shortTermGoal?: string;

  @IsString()
  @IsOptional()
  mediumTermGoal?: string;

  @IsString()
  @IsOptional()
  longTermGoal?: string;
}
