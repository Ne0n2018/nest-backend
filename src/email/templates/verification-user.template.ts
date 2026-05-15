interface Props {
  code: string;
}

export function VerificationUserTemplate({ code }: Props): string {
  const base =
    process.env.BACKEND_PUBLIC_URL ||
    `http://localhost:${process.env.PORT || 4000}`;
  const link = `${base}/api/auth/verify?code=${code}`;

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <p>Код подтверждения:</p>
      <h2 style="letter-spacing: 4px;">${code}</h2>
      <p>
        <a href="${link}" style="color: #ff6600;">Подтвердить регистрацию</a>
      </p>
    </div>
  `;
}
