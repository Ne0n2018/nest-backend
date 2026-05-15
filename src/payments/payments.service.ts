import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

import type {
  BePaidCheckoutRequest,
  BePaidCheckoutResponse,
  PaymentData,
} from '../../types/bepaid';

interface CreatePaymentInput {
  description: string;
  orderId: number;
  amount: number; // сумма в BYN (рубли, не копейки)
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

/**
 * Платёжный сервис на BePaid.
 * Документация: https://docs.bepaid.by/ru/checkouts/
 *
 * Для запуска нужны переменные окружения:
 *   BEPAID_SHOP_ID      — id магазина
 *   BEPAID_SECRET_KEY   — секретный ключ
 *   BEPAID_CALLBACK_URL — куда редиректить пользователя после оплаты
 *   BEPAID_API_URL      — (опционально) https://checkout.bepaid.by по умолчанию
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  async createPayment(details: CreatePaymentInput): Promise<PaymentData> {
    const apiUrl =
      process.env.BEPAID_API_URL || 'https://checkout.bepaid.by';
    const shopId = process.env.BEPAID_SHOP_ID as string;
    const secretKey = process.env.BEPAID_SECRET_KEY as string;

    const payload: BePaidCheckoutRequest = {
      checkout: {
        transaction_type: 'payment',
        order: {
          amount: Math.round(details.amount * 100), // BYN → копейки
          currency: 'BYN',
          description: details.description,
          tracking_id: String(details.orderId),
        },
        settings: {
          return_url: process.env.BEPAID_CALLBACK_URL as string,
          notification_url: process.env.BEPAID_NOTIFICATION_URL,
          language: 'ru',
        },
        customer: {
          email: details.email,
          first_name: details.firstName,
          last_name: details.lastName,
          phone: details.phone,
        },
      },
    };

    try {
      const { data } = await axios.post<BePaidCheckoutResponse>(
        `${apiUrl}/ctp/api/checkouts`,
        payload,
        {
          auth: { username: shopId, password: secretKey },
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        },
      );

      return {
        id: data.checkout.token,
        status: 'pending',
        confirmation: {
          type: 'redirect',
          confirmation_url: data.checkout.redirect_url,
        },
      };
    } catch (e: unknown) {
      const msg =
        axios.isAxiosError(e) && e.response
          ? `${e.response.status} ${JSON.stringify(e.response.data)}`
          : (e as Error).message;
      this.logger.error(`BePaid createPayment failed: ${msg}`);
      throw e;
    }
  }
}
