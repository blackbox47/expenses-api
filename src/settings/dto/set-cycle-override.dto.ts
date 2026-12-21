import { Matches } from 'class-validator';

export class SetCycleOverrideDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate must be a YYYY-MM-DD date' })
  startDate: string;
}
