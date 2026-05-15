/**
 * Типы для интеграции с BePaid (https://docs.bepaid.by/).
 * BePaid — белорусская платёжная система, работает в BYN.
 *
 * Amount у BePaid передаётся в копейках (копейках белорусского рубля),
 * т.е. 100 BYN = 10000 в поле amount.
 */

export interface BePaidCheckoutRequest {
  checkout: {
    transaction_type: 'payment';
    order: {
      amount: number; // в копейках
      currency: 'BYN';
      description: string;
      tracking_id: string; // наш id заказа (строкой)
    };
    settings: {
      return_url: string;
      notification_url?: string;
      language?: 'ru' | 'en' | 'be';
    };
    customer?: {
      email?: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
    };
  };
}

export interface BePaidCheckoutResponse {
  checkout: {
    token: string;
    redirect_url: string;
    version: number;
  };
}

/**
 * Платёжные данные, которые мы сохраняем/возвращаем из PaymentsService.
 */
export interface PaymentData {
  id: string; // BePaid token
  status: 'pending';
  confirmation: {
    type: 'redirect';
    confirmation_url: string;
  };
}

/**
 * Колбэк/нотификация от BePaid.
 * Статусы: successful, failed, incomplete, expired, canceled.
 */
export type PaymentCallbackData = {
  transaction: {
    uid: string;
    status: 'successful' | 'failed' | 'incomplete' | 'expired' | 'canceled';
    amount: number; // в копейках
    currency: 'BYN';
    description?: string;
    tracking_id: string;
    message?: string;
    test: boolean;
    created_at?: string;
    paid_at?: string | null;
    payment_method_type?: string;
  };
};
