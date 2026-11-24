import nodemailer from "nodemailer";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const DEFAULT_CLIENT_URL = "http://localhost:5173";
const DEFAULT_FROM_NAME = "SpotDine";
const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 465;

export type EmailDelivery = "sent" | "console" | "failed";
export type EmailProvider = "smtp" | "brevo";

export interface EmailResult {
  delivery: "sent" | "console";
}

interface EmailMessage {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

const getClientUrl = (): string =>
  (process.env.CLIENT_URL?.trim() || DEFAULT_CLIENT_URL).replace(/\/+$/, "");

export const appUrl = (path: string): string => `${getClientUrl()}${path}`;

const isProduction = (): boolean => process.env.NODE_ENV === "production";

const readSmtpConfig = (): SmtpConfig => {
  const parsedPort = Number(process.env.SMTP_PORT?.trim() || DEFAULT_SMTP_PORT);
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : DEFAULT_SMTP_PORT;
  const secureSetting = process.env.SMTP_SECURE?.trim().toLowerCase();

  return {
    host: process.env.SMTP_HOST?.trim() || DEFAULT_SMTP_HOST,
    port,
    // Port 465 uses implicit TLS; port 587 upgrades with STARTTLS.
    secure: secureSetting ? secureSetting === "true" : port === 465,
    user: process.env.SMTP_USER?.trim() ?? "",
    pass: process.env.SMTP_PASS?.trim() ?? "",
  };
};

// EMAIL_PROVIDER wins when set. SMTP is the default because it works with a
// free Gmail account and needs no domain or paid plan. Brevo stays available as
// an API-based alternative.
export const emailProvider = (): EmailProvider => {
  const configured = process.env.EMAIL_PROVIDER?.trim().toLowerCase();

  if (configured === "brevo") return "brevo";
  if (configured === "smtp") return "smtp";

  if (process.env.BREVO_API_KEY?.trim() && !readSmtpConfig().user) {
    return "brevo";
  }

  return "smtp";
};

// SMTP can send from the authenticated Gmail address, so EMAIL_FROM is optional.
const fromAddress = (provider: EmailProvider): string => {
  const configured = process.env.EMAIL_FROM?.trim();
  if (configured) return configured;

  return provider === "smtp" ? readSmtpConfig().user : "";
};

export const isEmailConfigured = (): boolean => {
  const provider = emailProvider();

  if (!fromAddress(provider)) return false;
  if (provider === "brevo") return Boolean(process.env.BREVO_API_KEY?.trim());

  const smtp = readSmtpConfig();
  return Boolean(smtp.user && smtp.pass);
};

// "sent" means a provider is configured. "console" means development mail is
// being printed locally. "failed" means production is missing its provider.
export const emailDeliveryMode = (): EmailDelivery => {
  if (isEmailConfigured()) return "sent";
  return isProduction() ? "failed" : "console";
};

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

const printToConsole = (message: EmailMessage): EmailResult => {
  console.log(
    `[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`,
  );
  return { delivery: "console" };
};

const sendViaSmtp = async (
  message: EmailMessage,
  smtp: SmtpConfig,
  fromEmail: string,
  fromName: string,
): Promise<void> => {
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    await transporter.sendMail({
      from: { name: fromName, address: fromEmail },
      to: message.toName
        ? { name: message.toName, address: message.to }
        : message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  } finally {
    transporter.close();
  }
};

const sendViaBrevo = async (
  message: EmailMessage,
  apiKey: string,
  fromEmail: string,
  fromName: string,
): Promise<void> => {
  const response = await fetch(BREVO_ENDPOINT, {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { email: fromEmail, name: fromName },
      to: [
        {
          email: message.to,
          ...(message.toName ? { name: message.toName } : {}),
        },
      ],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Brevo rejected the email (${response.status}): ${body.slice(0, 300)}`,
    );
  }
};

const missingConfigMessage = (provider: EmailProvider): string =>
  provider === "brevo"
    ? "Email is not configured. Set BREVO_API_KEY and EMAIL_FROM in production."
    : "Email is not configured. Set SMTP_USER and SMTP_PASS in production.";

const handleSendFailure = (
  error: unknown,
  message: EmailMessage,
): EmailResult => {
  // In development, keep the app usable by printing the email instead of
  // failing the request when the provider rejects it. Production still
  // surfaces the provider error.
  if (!isProduction()) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[email:dev-fallback] ${reason}`);
    return printToConsole(message);
  }

  throw error;
};

export const sendEmail = async (message: EmailMessage): Promise<EmailResult> => {
  const provider = emailProvider();
  const fromEmail = fromAddress(provider);
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || DEFAULT_FROM_NAME;

  if (provider === "brevo") {
    const apiKey = process.env.BREVO_API_KEY?.trim();

    if (!apiKey || !fromEmail) {
      if (isProduction()) throw new Error(missingConfigMessage(provider));
      return printToConsole(message);
    }

    try {
      await sendViaBrevo(message, apiKey, fromEmail, fromName);
      return { delivery: "sent" };
    } catch (error: unknown) {
      return handleSendFailure(error, message);
    }
  }

  const smtp = readSmtpConfig();

  if (!smtp.user || !smtp.pass || !fromEmail) {
    if (isProduction()) throw new Error(missingConfigMessage(provider));
    return printToConsole(message);
  }

  try {
    await sendViaSmtp(message, smtp, fromEmail, fromName);
    return { delivery: "sent" };
  } catch (error: unknown) {
    return handleSendFailure(error, message);
  }
};

export const sendVerificationEmail = async (
  user: { name: string; email: string },
  rawToken: string,
): Promise<EmailResult> => {
  const link = appUrl(`/verify-email?token=${encodeURIComponent(rawToken)}`);
  const text = [
    `Hi ${user.name},`,
    "",
    "Confirm your email address to finish setting up your SpotDine account:",
    link,
    "",
    "This link expires in 24 hours. If you did not create an account, you can ignore this email.",
  ].join("\n");

  return await sendEmail({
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
): Promise<EmailResult> => {
  const link = appUrl(`/reset-password?token=${encodeURIComponent(rawToken)}`);
  const text = [
    `Hi ${user.name},`,
    "",
    "We received a request to reset your SpotDine password:",
    link,
    "",
    "This link expires in 1 hour. If you did not request a reset, you can ignore this email.",
  ].join("\n");

  return await sendEmail({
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
