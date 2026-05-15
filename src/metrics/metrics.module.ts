import { Global, Module } from '@nestjs/common';
import {
  PrometheusModule,
  makeCounterProvider,
} from '@willsoto/nestjs-prometheus';

import {
  MetricsService,
  PRODUCT_ORDERS_METRIC,
  PRODUCT_VIEWS_METRIC,
} from './metrics.service';

@Global()
@Module({
  imports: [
    PrometheusModule.register({
      path: '/metrics',
      // Счётчики сами попадут в реестр по умолчанию,
      // плюс дефолтные метрики Node.js (event loop, heap, GC и т.п.)
      defaultMetrics: {
        enabled: true,
        config: {
          prefix: 'pizza_',
        },
      },
    }),
  ],
  providers: [
    MetricsService,
    makeCounterProvider({
      name: PRODUCT_VIEWS_METRIC,
      help: 'Количество просмотров карточек товаров в текущем месяце',
      labelNames: ['product_id', 'product_name'],
    }),
    makeCounterProvider({
      name: PRODUCT_ORDERS_METRIC,
      help: 'Количество заказанных единиц товара в текущем месяце',
      labelNames: ['product_id', 'product_name'],
    }),
  ],
  exports: [MetricsService],
})
export class MetricsModule {}
