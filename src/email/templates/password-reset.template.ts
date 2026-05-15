interface Props {
  link: string;
  fullName: string;
}

export function PasswordResetTemplate({ link, fullName }: Props): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>Смена пароля</h1>
      <p>Здравствуйте, <strong>${fullName}</strong>!</p>
      <p>
        Мы получили запрос на смену пароля для вашей учётной записи в Next Pizza.
        Чтобы установить новый пароль, перейдите по ссылке ниже:
      </p>
      <p>
        <a href="${link}"
           style="display: inline-block; padding: 12px 20px; background: #ff6900;
                  color: white; border-radius: 8px; text-decoration: none;">
          Сменить пароль
        </a>
      </p>
      <p style="color: #666; font-size: 13px;">
        Ссылка действительна 30 минут. Если вы не запрашивали смену пароля —
        просто проигнорируйте это письмо.
      </p>
    </div>
  `;
}
