import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  Between,
  FindOperator,
  LessThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { SubCategory } from '../categories/entities/sub-category.entity';
import { getPayCycle, localYear } from '../common/pay-cycle';
import { SettingsService } from '../settings/settings.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ReportQueryDto } from './dto/report-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { Expense } from './entities/expense.entity';

type SummaryGroup = 'month' | 'year' | 'category';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense)
    private readonly expensesRepository: Repository<Expense>,
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
    @InjectRepository(SubCategory)
    private readonly subCategoriesRepository: Repository<SubCategory>,
    private readonly settingsService: SettingsService,
  ) {}

  findAll(options?: {
    limit?: number;
    year?: number;
    month?: number;
    from?: Date;
    to?: Date;
  }) {
    const where = options?.from || options?.to
      ? { spentAt: this.rangeOperator(options.from, options.to) }
      : options?.year && options?.month
        ? {
            spentAt: Between(
              new Date(options.year, options.month - 1, 1, 0, 0, 0, 0),
              new Date(options.year, options.month, 0, 23, 59, 59, 999),
            ),
          }
        : options?.year
          ? {
              spentAt: Between(
                new Date(options.year, 0, 1, 0, 0, 0, 0),
                new Date(options.year, 11, 31, 23, 59, 59, 999),
              ),
            }
          : undefined;

    return this.expensesRepository.find({
      where,
      relations: ['category', 'subCategory'],
      order: { spentAt: 'DESC', createdAt: 'DESC' },
      take: options?.limit,
    });
  }

  /** `from` is inclusive, `to` is exclusive. */
  private rangeOperator(from?: Date, to?: Date): FindOperator<Date> {
    if (from && to) {
      if (from >= to) {
        throw new BadRequestException('`from` must be before `to`');
      }
      return And(MoreThanOrEqual(from), LessThan(to));
    }
    return from ? MoreThanOrEqual(from) : LessThan(to as Date);
  }

  findRecent(limit = 10) {
    return this.findAll({ limit });
  }

  async findOne(id: number) {
    const expense = await this.expensesRepository.findOne({
      where: { id },
      relations: ['category', 'subCategory'],
    });

    if (!expense) {
      throw new NotFoundException(`Expense #${id} not found`);
    }

    return expense;
  }

  async getSummary(groupBy: SummaryGroup = 'month') {
    const expenses = await this.findAll();

    if (groupBy === 'category') {
      const map = new Map<
        string,
        { label: string; amount: number; count: number; color?: string }
      >();

      for (const expense of expenses) {
        const key = String(expense.categoryId);
        const current = map.get(key) ?? {
          label: expense.category?.name || `Category #${expense.categoryId}`,
          amount: 0,
          count: 0,
          color: expense.category?.color,
        };
        current.amount += Number(expense.amount);
        current.count += 1;
        map.set(key, current);
      }

      const rows = [...map.values()]
        .map((row) => ({
          label: row.label,
          amount: Number(row.amount.toFixed(2)),
          count: row.count,
          color: row.color,
        }))
        .sort((a, b) => b.amount - a.amount);

      return {
        groupBy,
        total: Number(rows.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
        count: expenses.length,
        rows,
      };
    }

    if (groupBy === 'year') {
      const map = new Map<number, { amount: number; count: number }>();

      for (const expense of expenses) {
        const year = localYear(new Date(expense.spentAt));
        const current = map.get(year) ?? { amount: 0, count: 0 };
        current.amount += Number(expense.amount);
        current.count += 1;
        map.set(year, current);
      }

      const rows = [...map.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([year, value]) => ({
          label: String(year),
          amount: Number(value.amount.toFixed(2)),
          count: value.count,
        }));

      return {
        groupBy,
        total: Number(rows.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
        count: expenses.length,
        rows,
      };
    }

    // "Month" means the pay cycle (calendar month when cycleStartDay is 1).
    const rule = await this.settingsService.getCycleRule();
    const cycleStartDay = rule.startDay;
    const map = new Map<
      number,
      { cycle: ReturnType<typeof getPayCycle>; amount: number; count: number }
    >();

    for (const expense of expenses) {
      const cycle = getPayCycle(new Date(expense.spentAt), rule);
      const key = cycle.start.getTime();
      const current = map.get(key) ?? { cycle, amount: 0, count: 0 };
      current.amount += Number(expense.amount);
      current.count += 1;
      map.set(key, current);
    }

    const rows = [...map.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, { cycle, amount, count }]) => ({
        label: cycle.label,
        amount: Number(amount.toFixed(2)),
        count,
        year: cycle.year,
        month: cycle.month,
        from: cycle.start.toISOString(),
        to: cycle.end.toISOString(),
      }));

    return {
      groupBy: 'month' as const,
      cycleStartDay,
      total: Number(rows.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
      count: expenses.length,
      rows,
    };
  }

  async getReport(query: ReportQueryDto) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from >= to) {
      throw new BadRequestException('`from` must be before `to`');
    }
    if (
      query.minAmount !== undefined &&
      query.maxAmount !== undefined &&
      query.minAmount > query.maxAmount
    ) {
      throw new BadRequestException('`minAmount` must not exceed `maxAmount`');
    }

    const qb = this.expensesRepository
      .createQueryBuilder('expense')
      .leftJoinAndSelect('expense.category', 'category')
      .leftJoinAndSelect('expense.subCategory', 'subCategory')
      .orderBy('expense.spentAt', 'DESC')
      .addOrderBy('expense.createdAt', 'DESC');

    if (from) qb.andWhere('expense.spentAt >= :from', { from });
    if (to) qb.andWhere('expense.spentAt < :to', { to });
    if (query.categoryIds?.length) {
      qb.andWhere('expense.categoryId IN (:...categoryIds)', {
        categoryIds: query.categoryIds,
      });
    }
    if (query.subCategoryIds?.length) {
      qb.andWhere('expense.subCategoryId IN (:...subCategoryIds)', {
        subCategoryIds: query.subCategoryIds,
      });
    }
    if (query.minAmount !== undefined) {
      qb.andWhere('expense.amount >= :minAmount', { minAmount: query.minAmount });
    }
    if (query.maxAmount !== undefined) {
      qb.andWhere('expense.amount <= :maxAmount', { maxAmount: query.maxAmount });
    }
    const search = query.q?.trim();
    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere(
        '(expense.note LIKE :pattern OR category.name LIKE :pattern OR subCategory.name LIKE :pattern)',
        { pattern },
      );
    }

    const expenses = await qb.getMany();
    const rule = await this.settingsService.getCycleRule();
    const cycleStartDay = rule.startDay;

    let total = 0;
    const byCategory = new Map<
      number,
      { id: number; label: string; color?: string; icon?: string; amount: number; count: number }
    >();
    const bySubCategory = new Map<
      string,
      {
        id: number | null;
        categoryId: number;
        label: string;
        categoryLabel: string;
        color?: string;
        amount: number;
        count: number;
      }
    >();
    const byCycle = new Map<
      number,
      { label: string; from: string; to: string; amount: number; count: number }
    >();

    for (const expense of expenses) {
      const amount = Number(expense.amount);
      total += amount;

      const categoryLabel = expense.category?.name || `Category #${expense.categoryId}`;
      const category = byCategory.get(expense.categoryId) ?? {
        id: expense.categoryId,
        label: categoryLabel,
        color: expense.category?.color,
        icon: expense.category?.icon,
        amount: 0,
        count: 0,
      };
      category.amount += amount;
      category.count += 1;
      byCategory.set(expense.categoryId, category);

      const subKey = `${expense.categoryId}:${expense.subCategoryId ?? 'none'}`;
      const sub = bySubCategory.get(subKey) ?? {
        id: expense.subCategoryId ?? null,
        categoryId: expense.categoryId,
        label: expense.subCategory?.name || 'No sub-category',
        categoryLabel,
        color: expense.category?.color,
        amount: 0,
        count: 0,
      };
      sub.amount += amount;
      sub.count += 1;
      bySubCategory.set(subKey, sub);

      const cycle = getPayCycle(new Date(expense.spentAt), rule);
      const cycleKey = cycle.start.getTime();
      const cycleRow = byCycle.get(cycleKey) ?? {
        label: cycle.label,
        from: cycle.start.toISOString(),
        to: cycle.end.toISOString(),
        amount: 0,
        count: 0,
      };
      cycleRow.amount += amount;
      cycleRow.count += 1;
      byCycle.set(cycleKey, cycleRow);
    }

    const round = (value: number) => Number(value.toFixed(2));
    const withShare = <T extends { amount: number }>(rows: T[]) =>
      rows.map((row) => ({
        ...row,
        amount: round(row.amount),
        share: total > 0 ? round((row.amount / total) * 100) : 0,
      }));

    return {
      cycleStartDay,
      total: round(total),
      count: expenses.length,
      byCategory: withShare([...byCategory.values()].sort((a, b) => b.amount - a.amount)),
      bySubCategory: withShare(
        [...bySubCategory.values()].sort((a, b) => b.amount - a.amount),
      ),
      byCycle: withShare(
        [...byCycle.entries()].sort((a, b) => b[0] - a[0]).map(([, row]) => row),
      ),
      expenses,
    };
  }

  private async assertCategoryAndSubCategory(
    categoryId: number,
    subCategoryId?: number | null,
  ) {
    const category = await this.categoriesRepository.findOne({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundException(`Category #${categoryId} not found`);
    }

    if (subCategoryId == null) {
      return { category, subCategory: null };
    }

    const subCategory = await this.subCategoriesRepository.findOne({
      where: { id: subCategoryId },
    });

    if (!subCategory) {
      throw new NotFoundException(`Sub-category #${subCategoryId} not found`);
    }

    if (subCategory.categoryId !== categoryId) {
      throw new BadRequestException(
        'Sub-category does not belong to the selected category',
      );
    }

    return { category, subCategory };
  }

  async create(dto: CreateExpenseDto) {
    await this.assertCategoryAndSubCategory(dto.categoryId, dto.subCategoryId);

    const expense = this.expensesRepository.create({
      amount: dto.amount.toFixed(2),
      note: dto.note?.trim() || null,
      spentAt: new Date(dto.spentAt),
      categoryId: dto.categoryId,
      subCategoryId: dto.subCategoryId ?? null,
    });

    const saved = await this.expensesRepository.save(expense);
    return this.findOne(saved.id);
  }

  async update(id: number, dto: UpdateExpenseDto) {
    const expense = await this.findOne(id);

    const nextCategoryId = dto.categoryId ?? expense.categoryId;
    const nextSubCategoryId =
      dto.subCategoryId !== undefined ? dto.subCategoryId : expense.subCategoryId;

    await this.assertCategoryAndSubCategory(nextCategoryId, nextSubCategoryId);

    // Write columns directly: `save()` on the entity loaded with its relations would let the
    // stale `category` / `subCategory` objects override the new foreign keys.
    await this.expensesRepository.update(id, {
      amount: dto.amount !== undefined ? dto.amount.toFixed(2) : expense.amount,
      note: dto.note !== undefined ? dto.note.trim() || null : expense.note,
      spentAt: dto.spentAt !== undefined ? new Date(dto.spentAt) : expense.spentAt,
      categoryId: nextCategoryId,
      subCategoryId: nextSubCategoryId ?? null,
    });
    return this.findOne(id);
  }

  async remove(id: number) {
    const expense = await this.findOne(id);
    await this.expensesRepository.remove(expense);
    return { deleted: true, id };
  }
}
