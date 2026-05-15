 HEAD
# nest-backend

# Next Pizza — NestJS backend

Порт backend-логики из Next.js-приложения `next-pizza` на NestJS 10.
Все бывшие API routes (`app/api/*`) и Server Actions (`app/actions.ts`) превращены в REST-эндпоинты.

## Стек

- **NestJS 10** (Express под капотом)
- **Prisma 5** + PostgreSQL (та же схема, что и в оригинале)
- **JWT** аутентификация через `@nestjs/jwt` + `passport-jwt`
- **Google OAuth 2.0** через `passport-google-oauth20`
- **bcryptjs** для хеширования паролей (pure JS, без native build)
- **class-validator / class-transformer** для DTO
- **Resend** для email
- **BePaid** для оплаты (BYN)
- **AWS S3** (через `@aws-sdk/client-s3`) — хранилище картинок товаров и ингредиентов

## Быстрый старт

```bash
# 1. Установить зависимости
npm install

# 2. Настроить переменные окружения
cp .env.example .env
# отредактируйте .env — особенно DATABASE_URL и JWT_SECRET

# 3. Применить схему и сгенерировать клиент
npm run prisma:push
npm run prisma:generate

# 4. (Опционально) Засеять демо-данными
npm run prisma:seed

# 5. Запустить в dev-режиме
npm run start:dev
```

Сервер поднимается на `http://localhost:4000/api`.

## Метрики и мониторинг

Приложение экспортит Prometheus-метрики на `GET /api/metrics` (текстовый формат exposition).

**Дефолтные метрики Node.js** (префикс `pizza_`): event loop lag, heap, GC, resident memory, количество открытых FD и т.д.

**Кастомные метрики популярности товаров:**

| Метрика | Тип | Лейблы | Когда инкрементится |
|---------|-----|--------|---------------------|
| `pizza_product_views_total` | Counter | `product_id`, `product_name` | На каждый `GET /api/products/:id` |
| `pizza_product_orders_total` | Counter | `product_id`, `product_name` | На каждый успешный `POST /api/checkout` (инкремент = `quantity` позиции) |

**Сброс счётчиков:** оба счётчика обнуляются cron-задачей `0 0 1 * *` (в 00:00 первого числа месяца) через `MetricsService.resetMonthlyCounters()`.

### Prometheus + Grafana (Docker)

```bash
docker compose up -d
```

- **Prometheus UI**: http://localhost:9090 (scrape target: `host.docker.internal:4000/api/metrics`)
- **Grafana**: http://localhost:3001 (логин/пароль: `admin` / `admin`, дашборд "Next Pizza — популярность товаров" уже провижинится из `grafana/dashboards/`)

Дашборд содержит:
- Топ-10 по просмотрам / заказам (bargauge)
- Динамика просмотров / заказов (rate за 5m)
- Всего просмотров, всего заказанных единиц, конверсия view→order за период

## Хранилище картинок (AWS S3)

Картинки товаров и ингредиентов лежат в S3. Поле `imageUrl` в БД хранит публичный URL объекта. При загрузке нового файла старый объект из нашего бакета удаляется автоматически.

### Переменные окружения

| Переменная | Описание |
|------------|----------|
| `AWS_REGION` | Регион бакета, например `eu-central-1` |
| `AWS_ACCESS_KEY_ID` | Access key ID IAM-пользователя |
| `AWS_SECRET_ACCESS_KEY` | Secret access key IAM-пользователя |
| `S3_BUCKET` | Имя бакета (например `next-pizza-assets`) |
| `S3_PUBLIC_URL` | (опционально) Базовый URL CDN/CloudFront. Если пусто — URL строится как `https://<bucket>.s3.<region>.amazonaws.com/<key>` |

### Права IAM

Минимально необходимые действия для бакета:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::next-pizza-assets/*"
    }
  ]
}
```

### Публичный доступ к бакету

В AWS Console → S3 → Bucket → **Permissions**:

1. Снять блокировку в "Block public access" (разрешить bucket policies).
2. Добавить **Bucket policy** для публичного чтения:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::next-pizza-assets/*"
    }
  ]
}
```

Альтернатива — закрыть бакет и отдавать картинки через CloudFront, тогда в `S3_PUBLIC_URL` прописываем базовый URL дистрибуции.

### Эндпоинты загрузки

Оба требуют JWT + роль `ADMIN`. Тело — `multipart/form-data` с полем `file` (jpeg/png/webp/gif, до 5 МБ).

| Метод | Путь | Описание |
|-------|------|----------|
| POST | `/products/:id/image` | Загрузить картинку продукта |
| POST | `/ingredients/:id/image` | Загрузить картинку ингредиента |

Ответ — `{ id, name, imageUrl }` с новым URL. Удобно тестировать прямо в Swagger UI (`/api/docs`) — там уже есть форма загрузки файла и подтяжка Bearer/cookie авторизации.

## Swagger

Интерактивная документация доступна на `http://localhost:4000/api/docs`.

В UI:
- 🔒 **jwt** — Bearer-токен из `POST /auth/login` (`access_token`).
- 🍪 **access_token** / **cartToken** — авторизация через cookie (Swagger UI автоматически подтягивает куки, т.к. включён `withCredentials`).

## Маршруты

Все эндпоинты под префиксом `/api`.

### Auth

| Метод | Путь | Описание | Было в Next.js |
|-------|------|----------|----------------|
| POST  | `/auth/register`         | Регистрация (bcrypt + email с кодом) | `actions.ts → registerUser` |
| POST  | `/auth/login`            | Логин по email/password, возвращает JWT + ставит cookie `access_token` | NextAuth CredentialsProvider |
| POST  | `/auth/logout`           | Удалить cookie                        | — |
| GET   | `/auth/verify?code=xxx`  | Подтверждение почты, редирект на фронт | `app/api/auth/verify` |
| GET   | `/auth/me`               | Текущий пользователь (JWT guard)      | `app/api/auth/me` |
| GET   | `/auth/google`           | Старт Google OAuth                    | NextAuth GoogleProvider |
| GET   | `/auth/google/callback`  | Google OAuth callback                 | NextAuth GoogleProvider |

### Users

| Метод | Путь | Описание |
|-------|------|----------|
| GET   | `/users`        | Список пользователей | `app/api/users` |
| GET   | `/users/admin`  | Список пользователей для админки (пагинация/поиск) |
| POST  | `/users`        | Создать пользователя |
| PATCH | `/users/me`     | Обновить текущего (JWT) |
| PATCH | `/users/:id/role` | Сменить роль (admin) |
| DELETE| `/users/:id`    | Удалить пользователя (admin) |

### Categories

| Метод | Путь | Описание |
|-------|------|----------|
| GET   | `/categories`     | Список категорий |
| POST  | `/categories`     | Создать категорию (admin) |
| PATCH | `/categories/:id` | Переименовать (admin) |
| DELETE| `/categories/:id` | Удалить (admin, только пустую) |

### Products

| Метод | Путь | Описание |
|-------|------|----------|
| GET   | `/products`            | Категории+продукты с фильтрами (sizes, pizzaTypes, ingredients, priceFrom, priceTo) — из `lib/find-pizzas.ts` |
| GET   | `/products/admin`      | Плоский список с пагинацией/поиском (admin) |
| GET   | `/products/search?query=...` | Поиск (было `app/api/products/search`) |
| GET   | `/products/:id`        | Продукт с items+ingredients |
| POST  | `/products`            | Создать продукт (admin) |
| PATCH | `/products/:id`        | Обновить продукт (admin) |
| DELETE| `/products/:id`        | Удалить продукт (admin) |
| POST  | `/products/:id/image`  | Загрузить картинку в S3 (admin, multipart `file`) |
| POST  | `/products/:id/items`  | Добавить вариант (цена/размер/тип) (admin) |
| PATCH | `/products/items/:itemId` | Обновить вариант (admin) |
| DELETE| `/products/items/:itemId` | Удалить вариант (admin) |

### Orders (admin-only)

| Метод | Путь | Описание |
|-------|------|----------|
| GET   | `/orders`              | Список заказов (фильтр по статусу/поиск по email/ФИО/телефону) |
| GET   | `/orders/summary`      | Агрегированная сводка (total / pending / succeeded / cancelled / revenue) |
| GET   | `/orders/:id`          | Детали заказа (позиции уже распарсены из JSON) |
| PATCH | `/orders/:id/status`   | Сменить статус (PENDING / SUCCEEDED / CANCELLED) |

### Ingredients

| Метод | Путь | Описание |
|-------|------|----------|
| GET   | `/ingredients` | Список ингредиентов |
| GET   | `/ingredients/:id` | Ингредиент по ID |
| POST  | `/ingredients` | Создать ингредиент (admin) |
| PATCH | `/ingredients/:id` | Обновить ингредиент (admin) |
| DELETE| `/ingredients/:id` | Удалить ингредиент (admin) |
| POST  | `/ingredients/:id/image` | Загрузить картинку в S3 (admin, multipart `file`) |

### Cart (cookie `cartToken`)

| Метод | Путь | Описание |
|-------|------|----------|
| GET    | `/cart`       | Корзина по токену из cookie |
| POST   | `/cart`       | Добавить item, заводит cookie `cartToken` если нет |
| PATCH  | `/cart/:id`   | Обновить quantity |
| DELETE | `/cart/:id`   | Удалить item |

### Checkout

| Метод | Путь | Описание |
|-------|------|----------|
| POST | `/checkout`           | Оформить заказ (из `actions.ts → createOrder`), возвращает paymentUrl |
| POST | `/checkout/callback`  | Webhook BePaid (было `app/api/checkout/callback`) |

## Админ-панель (фронт)

В проекте `next-pizza` есть раздел `/admin` (папка `app/(admin)/admin/*`), доступный только пользователям с ролью `ADMIN`. Проверка выполняется в `layout.tsx` — не-админа редиректит на `/`, неавторизованного — тоже.

Разделы админки:

| Путь | Содержимое |
|------|------------|
| `/admin` | Сводка по заказам + кнопка «Открыть Grafana» |
| `/admin/products` | Список продуктов с поиском/пагинацией, удаление |
| `/admin/products/new` | Создание продукта (название, категория, ингредиенты) |
| `/admin/products/:id` | Редактирование, загрузка фото, управление вариантами (ProductItem) |
| `/admin/ingredients` | Список + форма добавления/редактирования, загрузка фото |
| `/admin/orders` | Список заказов с фильтром по статусу и поиском |
| `/admin/orders/:id` | Детали заказа, смена статуса |
| `/admin/users` | Список пользователей, смена роли, удаление |

Ссылка на Grafana берётся из `NEXT_PUBLIC_GRAFANA_URL` — кнопка есть в хедере админки и на главной странице дашборда. По умолчанию `http://localhost:3001`.

Чтобы назначить пользователю роль ADMIN с нуля (ещё нет ни одного админа), можно выставить её прямо в БД:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'you@example.com';
```

## Как подключить к фронту

В `next-pizza` замените базовый URL axios на NestJS:

```ts
// shared/services/instance.ts
export const axiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
  withCredentials: true,
});
```

Для JWT можно либо читать `access_token` из cookie, либо сохранять
`result.access_token` из `/auth/login` в `localStorage` и слать как
`Authorization: Bearer ...` (strategy поддерживает оба способа).

Server Actions (`createOrder`, `registerUser`, `updateUserInfo`) замените на
прямые вызовы `/api/checkout`, `/api/auth/register`, `/api/users/me`.

## Структура

```
next-pizza-nest/
├── prisma/
│   ├── schema.prisma       # скопировано из next-pizza/prisma
│   ├── const.ts            # seed data
│   └── seed.ts
├── src/
│   ├── main.ts             # bootstrap, CORS, cookie-parser, ValidationPipe
│   ├── app.module.ts
│   ├── prisma/             # PrismaService (global)
│   ├── auth/               # register/login/verify/me/google
│   │   ├── dto/
│   │   ├── guards/
│   │   └── strategies/
│   ├── users/
│   ├── products/
│   ├── ingredients/
│   ├── cart/
│   ├── checkout/
│   ├── payments/           # BePaid
│   ├── email/              # Resend + HTML-шаблоны
│   ├── metrics/            # Prometheus + custom counters
│   ├── s3/                 # AWS S3 клиент (global module)
│   └── common/
│       ├── decorators/     # @CurrentUser
│       ├── middleware/     # LoggerMiddleware
│       └── pipes/          # ImageFilePipe
├── types/
│   └── bepaid.ts
├── .env.example
├── nest-cli.json
├── package.json
└── tsconfig.json
```

