const MAILERSEND_ENDPOINT = "https://api.mailersend.com/v1/email";
const DEFAULT_CLIENT_URL = "http://localhost:5173";
const DEFAULT_FROM_NAME = "SpotDine";

interface EmailMessage {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
}

const getClientUrl = (): string =>
  (process.env.CLIENT_URL?.trim() || DEFAULT_CLIENT_URL).replace(/\/+$/, "");

export const appUrl = (path: string): string => `${getClientUrl()}${path}`;

const isProduction = (): boolean => process.env.NODE_ENV === "production";

const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );

const emailLayout = (heading: string, body: string): string => `
  <div style="font-family: Arial, sans-serif; color: #1a1c1c; line-height: 1.6; max-width: 560px; margin: 0 auto;">
    <h1 style="font-size: 22px; margin-bottom: 16px;">${escapeHtml(heading)}</h1>
    ${body}
    <p style="margin-top: 28px; font-size: 12px; color: #6b6b6b;">
      SpotDine — curated dining reservations
    </p>
  </div>
`;

export const sendEmail = async (message: EmailMessage): Promise<void> => {
  const apiKey = process.env.MAILERSEND_API_KEY?.trim();
  const fromEmail = process.env.EMAIL_FROM?.trim();
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || DEFAULT_FROM_NAME;

  // Local development should work without an email account. The full message,
  // including verification/reset links, is printed to the server console.
  if (!apiKey || !fromEmail) {
    if (isProduction()) {
      throw new Error(
        "Email is not configured. Set MAILERSEND_API_KEY and EMAIL_FROM in production.",
      );
    }

    console.log(
      `[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`,
    );
    return;
  }

  const response = await fetch(MAILERSEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: JSON.stringify({
      from: { email: fromEmail, name: fromName },
      to: [
        {
          email: message.to,
          ...(message.toName ? { name: message.toName } : {}),
        },
      ],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `MailerSend rejected the email (${response.status}): ${body.slice(0, 300)}`,
    );
  }
};

export const sendVerificationEmail = async (
  user: { name: string; email: string },
  rawToken: string,
): Promise<void> => {
  const link = appUrl(`/verify-email?token=${encodeURIComponent(rawToken)}`);
  const text = [
    `Hi ${user.name},`,
    "",
    "Confirm your email address to finish setting up your SpotDine account:",
    link,
    "",
    "This link expires in 24 hours. If you did not create an account, you can ignore this email.",
  ].join("\n");

  await sendEmail({
    to: user.email,
    toName: user.name,
    subject: "Verify your SpotDine email",
    text,
    html: emailLayout(
      "Verify your email",
      `<p>Hi ${escapeHtml(user.name)},</p>
       <p>Confirm your email address to finish setting up your SpotDine account.</p>
       <p><a href="${link}" style="color: #8a5a2b;">Verify my email</a></p>
       <p style="font-size: 12px; color: #6b6b6b;">This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>`,
    ),
  });
};

export const sendPasswordResetEmail = async (
  user: { name: string; email: string },
  rawToken: string,
): Promise<void> => {
  const link = appUrl(`/reset-password?token=${encodeURIComponent(rawToken)}`);
  const text = [
    `Hi ${user.name},`,
    "",
    "We received a request to reset your SpotDine password:",
    link,
    "",
    "This link expires in 1 hour. If you did not request a reset, you can ignore this email.",
  ].join("\n");

  await sendEmail({
    to: user.email,
    toName: user.name,
    subject: "Reset your SpotDine password",
    text,
    html: emailLayout(
      "Reset your password",
      `<p>Hi ${escapeHtml(user.name)},</p>
       <p>We received a request to reset your SpotDine password.</p>
       <p><a href="${link}" style="color: #8a5a2b;">Choose a new password</a></p>
       <p style="font-size: 12px; color: #6b6b6b;">This link expires in 1 hour. If you did not request a reset, you can ignore this email.</p>`,
    ),
  });
};
