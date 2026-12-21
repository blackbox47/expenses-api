import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * A pay cycle that started on a different date than the salary day, e.g. salary arrived on
 * 22 Dec instead of 25 Dec. Dates are local calendar days stored as "YYYY-MM-DD".
 */
@Entity('cycle_overrides')
export class CycleOverride {
  /** The cycle's normal start date. */
  @PrimaryColumn({ type: 'varchar', length: 10 })
  cycleKey: string;

  /** The date the cycle actually started. */
  @Column({ type: 'varchar', length: 10 })
  startDate: string;

  @UpdateDateColumn()
  updatedAt: Date;
}
