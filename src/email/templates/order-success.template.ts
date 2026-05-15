import { CartItem, Ingredient, Product, ProductItem } from '@prisma/client';

export type CartItemDTO = CartItem & {
  productItem: ProductItem & { product: Product };
  ingredients: Ingredient[];
};

interface Props {
  orderId: number;
  items: CartItemDTO[];
}

export function OrderSuccessTemplate({ orderId, items }: Props): string {
  const rows = items
    .map(
      (item) =>
        `<li>${item.productItem.product.name} | ${item.productItem.price} Br x ${item.quantity} шт. = ${item.productItem.price * item.quantity} Br</li>`,
    )
    .join('');

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>Спасибо за покупку! 🎉</h1>
      <p>Ваш заказ #${orderId} оплачен. Список товаров:</p>
      <hr />
      <ul>${rows}</ul>
    </div>
  `;
}
