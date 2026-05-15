import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectMetric } from '@willsoto/nestjs-prometheus';
import { Counter } from 'prom-client';

export const PRODUCT_VIEWS_METRIC = 'pizza_product_views_total';
export const PRODUCT_ORDERS_METRIC = 'pizza_product_orders_total';

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);

  constructor(
    @InjectMetric(PRODUCT_VIEWS_METRIC)
    private readonly productViews: Counter<string>,

    @InjectMetric(PRODUCT_ORDERS_METRIC)
    private readonly productOrders: Counter<string>,
  ) {}

  /** Фиксируем просмотр карточки товара (GET /products/:id). */
  trackProductView(productId: number, productName: string) {
    this.productViews.inc({
      product_id: String(productId),
      product_name: productName,
    });
  }

  /** Фиксируем заказ товара с учётом количества в корзине. */
  trackProductOrder(productId: number, productName: string, quantity = 1) {
    this.productOrders.inc(
      {
        product_id: String(productId),
        product_name: productName,
      },
      quantity,
    );
  }

  /**
   * Сбрасываем оба счётчика в 00:00 первого числа каждого месяца.
   * cron: "0 0 1 * *"
   */
  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  resetMonthlyCounters() {
    this.productViews.reset();
    this.productOrders.reset();
    this.logger.log('Monthly product popularity counters reset to zero');
  }
}
