export type AuthErrorContext = "signin" | "signup" | "reset" | "oauth";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

interface AuthErrorDetails {
  message: string;
  status: number;
  code: string;
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function normalizeMessage(value: unknown, depth = 0): string {
  if (typeof value !== "string" || depth > 2) return "";
  const text = value.trim();
  if (!text) return "";
  if (/^(?:\{\}|\[\]|\[object object\]|undefined|null)$/i.test(text)) return "";

  if (
    (text.startsWith("{") && text.endsWith("}")) ||
    (text.startsWith("[") && text.endsWith("]"))
  ) {
    try {
      const parsed: unknown = JSON.parse(text);
      const nested = extractText(parsed, depth + 1);
      return nested;
    } catch {
      // Not JSON; treat it as plain text.
    }
  }
  return text;
}

function extractText(value: unknown, depth = 0): string {
  if (typeof value === "string") return normalizeMessage(value, depth);
  const record = readRecord(value);
  if (!record || depth > 2) return "";

  for (const key of ["message", "msg", "error_description", "error", "error_message"]) {
    const nested = extractText(record[key], depth + 1);
    if (nested) return nested;
  }
  return "";
}

function readStatus(value: unknown): number {
  const record = readRecord(value);
  if (!record) return 0;
  for (const key of ["status", "statusCode"]) {
    const raw = record[key];
    const status = typeof raw === "number" ? raw : Number(raw);
    if (Number.isFinite(status) && status > 0) return status;
  }
  return readStatus(record.cause);
}

export function readAuthError(error: unknown): AuthErrorDetails {
  const record = readRecord(error);
  const code = String(record?.code ?? record?.error_code ?? "").trim().toLowerCase();
  return {
    message: extractText(error),
    status: readStatus(error),
    code,
  };
}

export function getAuthErrorMessage(
  error: unknown,
  context: AuthErrorContext,
  t: Translate
): string {
  const { message, status, code } = readAuthError(error);
  const lower = message.toLowerCase();

  if (lower.includes("email not confirmed")) {
    return t("Your email is not confirmed yet. Open the confirmation link we sent you, then sign in.");
  }
  if (lower.includes("invalid login credentials")) {
    return t("Incorrect email or password.");
  }
  if (
    lower.includes("already registered") ||
    lower.includes("already exists") ||
    code === "user_already_exists" ||
    code === "email_exists"
  ) {
    return t("This email is already registered. Sign in or use another email address.");
  }
  if (
    status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    lower.includes("rate limit") ||
    lower.includes("for security purposes, you can only request this after")
  ) {
    return t("Too many email attempts. Please wait a few minutes and try again.");
  }
  if (
    lower.includes("error sending") ||
    lower.includes("could not send email") ||
    lower.includes("confirmation email") ||
    lower.includes("smtp") ||
    lower.includes("gomail")
  ) {
    return t("Could not send the confirmation email. Please try again in a few minutes.");
  }
  if (
    code === "signup_disabled" ||
    lower.includes("signups not allowed") ||
    lower.includes("signup is disabled")
  ) {
    return t("New account sign-ups are currently disabled. Please contact support.");
  }
  if (
    code === "weak_password" ||
    (lower.includes("password") &&
      (lower.includes("6 characters") ||
        lower.includes("least 6") ||
        lower.includes("weak") ||
        lower.includes("too short")))
  ) {
    return t("The password must be at least 6 characters long.");
  }
  if (
    code === "email_address_invalid" ||
    lower.includes("invalid email") ||
    lower.includes("unable to validate email")
  ) {
    return t("Please enter a valid email address.");
  }
  if (
    code === "request_timeout" ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed")
  ) {
    return t("Could not connect to the authentication service. Check your connection and try again.");
  }
  if (status >= 500 || code === "unexpected_failure") {
    return context === "signup"
      ? t("Could not create your account or send the confirmation email right now. Please try again in a few minutes.")
      : t("The authentication service is temporarily unavailable. Please try again in a few minutes.");
  }

  // Anything that is not a sensible single-line message is hidden so UI never
  // renders raw payloads such as "{}" or "[object Object]".
  if (message && !/^\{.*\}$/.test(message) && !/^\[.*\]$/.test(message)) {
    return message.length > 240 ? `${message.slice(0, 237)}...` : message;
  }

  if (context === "signup") return t("Could not create your account. Please try again.");
  if (context === "reset") return t("Could not send the reset email.");
  return t("Authentication failed.");
}
