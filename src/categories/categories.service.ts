import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateSubCategoryDto } from './dto/create-sub-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { UpdateSubCategoryDto } from './dto/update-sub-category.dto';
import { Category } from './entities/category.entity';
import { SubCategory } from './entities/sub-category.entity';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
    @InjectRepository(SubCategory)
    private readonly subCategoriesRepository: Repository<SubCategory>,
  ) {}

  findAll() {
    return this.categoriesRepository.find({
      relations: ['subCategories'],
      order: {
        name: 'ASC',
        subCategories: {
          name: 'ASC',
        },
      },
    });
  }

  async findOne(id: number) {
    const category = await this.categoriesRepository.findOne({
      where: { id },
      relations: ['subCategories'],
      order: {
        subCategories: {
          name: 'ASC',
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category #${id} not found`);
    }

    return category;
  }

  async create(dto: CreateCategoryDto) {
    const existing = await this.categoriesRepository.findOne({
      where: { name: dto.name.trim() },
    });

    if (existing) {
      throw new ConflictException('Category name already exists');
    }

    const category = this.categoriesRepository.create({
      name: dto.name.trim(),
      icon: dto.icon?.trim() || 'grid',
      color: dto.color?.trim() || '#7F3DFF',
    });

    return this.categoriesRepository.save(category);
  }

  async update(id: number, dto: UpdateCategoryDto) {
    const category = await this.findOne(id);

    if (dto.name && dto.name.trim() !== category.name) {
      const existing = await this.categoriesRepository.findOne({
        where: { name: dto.name.trim() },
      });
      if (existing) {
        throw new ConflictException('Category name already exists');
      }
      category.name = dto.name.trim();
    }

    if (dto.icon !== undefined) {
      category.icon = dto.icon.trim() || category.icon;
    }

    if (dto.color !== undefined) {
      category.color = dto.color.trim() || category.color;
    }

    await this.categoriesRepository.save(category);
    return this.findOne(id);
  }

  async remove(id: number) {
    const category = await this.findOne(id);
    await this.categoriesRepository.remove(category);
    return { deleted: true, id };
  }

  async createSubCategory(categoryId: number, dto: CreateSubCategoryDto) {
    await this.findOne(categoryId);

    const existing = await this.subCategoriesRepository.findOne({
      where: {
        categoryId,
        name: dto.name.trim(),
      },
    });

    if (existing) {
      throw new ConflictException(
        'Sub-category name already exists in this category',
      );
    }

    const subCategory = this.subCategoriesRepository.create({
      name: dto.name.trim(),
      categoryId,
    });

    return this.subCategoriesRepository.save(subCategory);
  }

  async updateSubCategory(id: number, dto: UpdateSubCategoryDto) {
    const subCategory = await this.subCategoriesRepository.findOne({
      where: { id },
    });

    if (!subCategory) {
      throw new NotFoundException(`Sub-category #${id} not found`);
    }

    if (dto.name && dto.name.trim() !== subCategory.name) {
      const existing = await this.subCategoriesRepository.findOne({
        where: {
          categoryId: subCategory.categoryId,
          name: dto.name.trim(),
        },
      });

      if (existing) {
        throw new ConflictException(
          'Sub-category name already exists in this category',
        );
      }

      subCategory.name = dto.name.trim();
    }

    return this.subCategoriesRepository.save(subCategory);
  }

  async removeSubCategory(id: number) {
    const subCategory = await this.subCategoriesRepository.findOne({
      where: { id },
    });

    if (!subCategory) {
      throw new NotFoundException(`Sub-category #${id} not found`);
    }

    await this.subCategoriesRepository.remove(subCategory);
    return { deleted: true, id };
  }
}
