import { Controller, Get, Param, Query } from '@nestjs/common';
import { TimberService } from './timber.service';
import type { TimberCategory } from './timber.entity';

@Controller('timber')
export class TimberController {
  constructor(private readonly timberService: TimberService) {}

  @Get()
  async getAllTimber(@Query('category') _category?: string) {
    const cat = _category as TimberCategory | undefined;
    const timber = await this.timberService.findAll(cat);
    return {
      success: true,
      data: timber,
      count: timber.length,
    };
  }

  @Get('categories')
  async getCategories() {
    const categories = await this.timberService.getCategories();
    return {
      success: true,
      data: categories,
    };
  }

  @Get('scrape')
  async triggerScrape() {
    await this.timberService.scrapeAllPages();
    return {
      success: true,
      message: 'Scrape completed successfully',
    };
  }

  @Get('last-updated')
  async getLastUpdated() {
    const lastUpdated = await this.timberService.getLatestScrapeDate();
    return {
      success: true,
      data: {
        lastUpdated,
      },
    };
  }

  @Get(':category')
  async getTimberByCategory(@Param('category') category: string) {
    const cat = category as TimberCategory;
    const timber = await this.timberService.findByCategory(cat);
    return {
      success: true,
      data: timber,
      count: timber.length,
      category: cat,
    };
  }

  @Get(':category/search')
  async searchTimber(
    @Param('category') category: string,
    @Query('type') type?: string,
    @Query('size') size?: string,
  ) {
    const cat = category as TimberCategory;

    if (size) {
      const timber = await this.timberService.findBySize(cat, size);
      return {
        success: true,
        data: timber,
        count: timber.length,
        filters: { category: cat, size },
      };
    }

    if (type) {
      const timber = await this.timberService.findByType(cat, type);
      return {
        success: true,
        data: timber,
        count: timber.length,
        filters: { category: cat, type },
      };
    }

    const timber = await this.timberService.findByCategory(cat);
    return {
      success: true,
      data: timber,
      count: timber.length,
      filters: { category: cat },
    };
  }

  @Get(':category/types')
  async getTypesByCategory(@Param('category') _category: string) {
    const cat = _category as TimberCategory;
    const timber = await this.timberService.findByCategory(cat);
    const types = [...new Set(timber.map((t) => t.type))];
    return {
      success: true,
      data: types,
      count: types.length,
    };
  }

  @Get(':category/sizes')
  async getSizesByCategory(@Param('category') _category: string) {
    const cat = _category as TimberCategory;
    const timber = await this.timberService.findByCategory(cat);
    const sizes = [...new Set(timber.map((t) => t.size))];
    return {
      success: true,
      data: sizes,
      count: sizes.length,
    };
  }

  @Get(':category/price-list')
  async getPriceList(@Param('category') category: string) {
    const timber = await this.timberService.findByCategory(
      category as TimberCategory,
    );

    type PriceItem = {
      type: string;
      price: number;
      priceUnit: string | null;
      quickCode: string | null;
    };

    const groupedBySize = timber.reduce<Record<string, PriceItem[]>>(
      (acc, item) => {
        if (!acc[item.size]) {
          acc[item.size] = [];
        }
        acc[item.size].push({
          type: item.type,
          price: item.price,
          priceUnit: item.priceUnit,
          quickCode: item.quickCode,
        });
        return acc;
      },
      {},
    );

    return {
      success: true,
      data: groupedBySize,
      category,
    };
  }
}
