export type ActivityStatus = 'Pendiente' | 'Iniciado' | 'En Proceso' | 'Completado';

export class Activity {
  id: string;
  objectiveId: string;
  description: string;
  status: ActivityStatus;
  stage: string;
  essentialArea: string;
  areaLevel?: string;
  unitBudget: number;
  totalBudget: number;
  usedBudget?: number;
  availableBudget?: number;
  monthlyBudget?: number[];
  frequency: string;
  timesPerYear: number;
  startDate: string;
  endDate: string;
  responsible: string;
  currentSituation?: string;
  shortTermGoal?: string;
  mediumTermGoal?: string;
  longTermGoal?: string;
  createdBy?: string;
  updatedBy?: string;
}
