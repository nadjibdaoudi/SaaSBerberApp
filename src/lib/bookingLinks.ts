export const ARWAH_BOOKING_BASE_URL = "https://arwahthafef.vercel.app";

export function buildArwahBookingUrl(slug: string | null | undefined): string {
  const cleanSlug = String(slug || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!cleanSlug) return "";
  return `${ARWAH_BOOKING_BASE_URL}/?shop=${encodeURIComponent(cleanSlug)}`;
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (!text) throw new Error("Nothing to copy.");

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the legacy selection-based copy below.
    }
  }

  if (typeof document === "undefined") throw new Error("Clipboard is unavailable.");
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } finally {
    textarea.remove();
  }
  if (!copied) throw new Error("Copy command failed.");
}
