import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ReportQueryDto } from './dto/report-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { ExpensesService } from './expenses.service';

function parseDateParam(name: string, value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`\`${name}\` must be an ISO date string`);
  }
  return date;
}

@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  findAll(
    @Query('limit') limit?: string,
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.expensesService.findAll({
      limit: limit ? Number(limit) : undefined,
      year: year ? Number(year) : undefined,
      month: month ? Number(month) : undefined,
      from: parseDateParam('from', from),
      to: parseDateParam('to', to),
    });
  }

  @Get('report')
  getReport(@Query() query: ReportQueryDto) {
    return this.expensesService.getReport(query);
  }

  @Get('summary')
  getSummary(@Query('groupBy') groupBy?: 'month' | 'year' | 'category') {
    return this.expensesService.getSummary(groupBy ?? 'month');
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.expensesService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateExpenseDto) {
    return this.expensesService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expensesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.expensesService.remove(id);
  }
}
