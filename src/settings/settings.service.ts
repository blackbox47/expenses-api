import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { APP_SETTINGS_ID, AppSettings } from './entities/app-settings.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(AppSettings)
    private readonly settingsRepository: Repository<AppSettings>,
  ) {}

  async get() {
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

  async update(dto: UpdateSettingsDto) {
    const settings = await this.get();
    if (dto.cycleStartDay !== undefined) {
      settings.cycleStartDay = dto.cycleStartDay;
    }
    return this.settingsRepository.save(settings);
  }
}
