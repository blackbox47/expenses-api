import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export const APP_SETTINGS_ID = 1;

/** Single-row table: the app has one user, so settings are global. */
@Entity('app_settings')
export class AppSettings {
  @PrimaryColumn({ type: 'int' })
  id: number;

  /** Day of month a pay cycle starts (1 = calendar months). */
  @Column({ type: 'tinyint', unsigned: true, default: 1 })
  cycleStartDay: number;

  @UpdateDateColumn()
  updatedAt: Date;
}
