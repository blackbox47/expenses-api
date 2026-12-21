import { Body, Controller, Delete, Get, Param, Patch, Put } from '@nestjs/common';
import { SetCycleOverrideDto } from './dto/set-cycle-override.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  get() {
    return this.settingsService.get();
  }

  @Patch()
  update(@Body() dto: UpdateSettingsDto) {
    return this.settingsService.update(dto);
  }

  /** Start the cycle normally beginning on `cycleKey` (YYYY-MM-DD) on a different date. */
  @Put('cycle-overrides/:cycleKey')
  setCycleOverride(@Param('cycleKey') cycleKey: string, @Body() dto: SetCycleOverrideDto) {
    return this.settingsService.setCycleOverride(cycleKey, dto);
  }

  @Delete('cycle-overrides/:cycleKey')
  removeCycleOverride(@Param('cycleKey') cycleKey: string) {
    return this.settingsService.removeCycleOverride(cycleKey);
  }
}
