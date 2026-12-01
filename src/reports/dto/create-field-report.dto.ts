import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateFieldReportDto {
  @IsString()
  @IsNotEmpty()
  teamId: string;

  @IsNumber()
  @Min(2000)
  year: number;

  @IsNumber()
  @Min(0)
  firstTimeContacts: number;

  @IsNumber()
  @Min(0)
  interestedPeople: number;

  @IsNumber()
  @Min(0)
  heardGospel: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  seekingGodPeople?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  gospelResponseOpportunities?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  believersCount?: number;

  @IsNumber()
  @Min(0)
  baptizedCount: number;

  @IsNumber()
  @Min(0)
  activeBibleStudies: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  personalMentorships?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  newGroupsMeetingInYear?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  churchPerspectiveGroups?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  finalChurchesCount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  churchGenerations?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  ministerialTrainingCount?: number;

  @IsString()
  @IsOptional()
  ministerialTrainingOtherAreas?: string;

  @IsString()
  @IsOptional()
  otherTrainingAreas?: string;
}

export class UpdateFieldReportDto {
  @IsString()
  @IsOptional()
  teamId?: string;

  @IsNumber()
  @Min(2000)
  @IsOptional()
  year?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  firstTimeContacts?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  interestedPeople?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  heardGospel?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  seekingGodPeople?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  gospelResponseOpportunities?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  believersCount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  baptizedCount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  activeBibleStudies?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  personalMentorships?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  newGroupsMeetingInYear?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  churchPerspectiveGroups?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  finalChurchesCount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  churchGenerations?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  ministerialTrainingCount?: number;

  @IsString()
  @IsOptional()
  ministerialTrainingOtherAreas?: string;

  @IsString()
  @IsOptional()
  otherTrainingAreas?: string;
}

