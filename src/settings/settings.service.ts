import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CycleRule, validateCycleOverride } from '../common/pay-cycle';
import { SetCycleOverrideDto } from './dto/set-cycle-override.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { APP_SETTINGS_ID, AppSettings } from './entities/app-settings.entity';
import { CycleOverride } from './entities/cycle-override.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(AppSettings)
    private readonly settingsRepository: Repository<AppSettings>,
    @InjectRepository(CycleOverride)
    private readonly overridesRepository: Repository<CycleOverride>,
  ) {}

  private async getRow() {
    const existing = await this.settingsRepository.findOne({
      where: { id: APP_SETTINGS_ID },
    });
    if (existing) {
      return existing;
    }

    return this.settingsRepository.save(
      this.settingsRepository.create({ id: APP_SETTINGS_ID, cycleStartDay: 1 }),
    );
  }

  private async getOverrides() {
    const rows = await this.overridesRepository.find();
    return Object.fromEntries(rows.map((row) => [row.cycleKey, row.startDate]));
  }

  async get() {
    const [settings, cycleOverrides] = await Promise.all([
      this.getRow(),
      this.getOverrides(),
    ]);
    return { ...settings, cycleOverrides };
  }

  /** Salary day plus per-cycle start dates, for cycle calculations. */
  async getCycleRule(): Promise<CycleRule> {
    const { cycleStartDay, cycleOverrides } = await this.get();
    return { startDay: cycleStartDay, overrides: cycleOverrides };
  }

  async update(dto: UpdateSettingsDto) {
    const settings = await this.getRow();
    if (dto.cycleStartDay !== undefined && dto.cycleStartDay !== settings.cycleStartDay) {
      settings.cycleStartDay = dto.cycleStartDay;
      await this.settingsRepository.save(settings);
      // Adjusted dates are tied to the old salary day's cycles.
      await this.overridesRepository.clear();
    }
    return this.get();
  }

  async setCycleOverride(cycleKey: string, dto: SetCycleOverrideDto) {
    const rule = await this.getCycleRule();
    if (dto.startDate === cycleKey) {
      return this.removeCycleOverride(cycleKey);
    }
    const error = validateCycleOverride(rule, cycleKey, dto.startDate);
    if (error) {
      throw new BadRequestException(error);
    }
    await this.overridesRepository.save(
      this.overridesRepository.create({ cycleKey, startDate: dto.startDate }),
    );
    return this.get();
  }

  async removeCycleOverride(cycleKey: string) {
    await this.overridesRepository.delete({ cycleKey });
    return this.get();
  }
}
