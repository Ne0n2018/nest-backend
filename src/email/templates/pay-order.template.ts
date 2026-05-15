interface Props {
  orderId: number;
  totalAmount: number;
  paymentUrl: string;
}

export function PayOrderTemplate({
  orderId,
  totalAmount,
  paymentUrl,
}: Props): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>Заказ № ${orderId}!</h1>
      <p>
        Оплатите заказ на сумму <strong>${totalAmount} Br</strong>. Перейдите по
        <a href="${paymentUrl}">этой ссылке</a> для оплаты заказа.
      </p>
    </div>
  `;
}
