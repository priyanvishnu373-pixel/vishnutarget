function passesLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectSensitiveInput(text: string): string | null {
  const runs = text.match(/(?:\d[ -]?){13,19}/g) ?? [];
  for (const run of runs) {
    const cleaned = run.replace(/[ -]/g, "");
    if (cleaned.length >= 13 && cleaned.length <= 19 && passesLuhn(cleaned)) {
      return "That looks like a payment card number. Please remove it—Style Hub never asks for card details in chat.";
    }
  }
  const lowered = text.toLowerCase();
  if (/\b(password|passcode|otp|one[- ]time password|cvv|pin code)\b/.test(lowered)) {
    if (/[:=]|\b\d{4,8}\b|\bmy\s+(password|otp|pin)\b/.test(lowered)) {
      return "Please avoid sharing passwords, OTPs, or PINs here. Style Hub support will never request them.";
    }
  }
  return null;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!/^[+\d\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function formatPrice(price: number | null, currency = "₹"): string {
  if (price === null || Number.isNaN(price)) return "Price unavailable";
  const hasDecimals = Math.abs(price % 1) > 0.001;
  const formatted =
    currency === "₹"
      ? price.toLocaleString("en-IN", {
          minimumFractionDigits: hasDecimals ? 2 : 0,
          maximumFractionDigits: hasDecimals ? 2 : 0,
        })
      : price.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return `${currency}${formatted}`;
}

export function stockLabel(status: string): string {
  switch (status) {
    case "in_stock":
      return "In stock";
    case "low_stock":
      return "Low stock";
    case "out_of_stock":
      return "Out of stock";
    default:
      return "Availability unavailable";
  }
}

export function formatStockSummary(
  status: string,
  stockQuantity: number | null
): string {
  if (stockQuantity === null || Number.isNaN(stockQuantity)) {
    return stockLabel(status);
  }
  if (stockQuantity <= 0) {
    return "Out of stock";
  }
  if (status === "low_stock") {
    return `${stockQuantity} left · Low stock`;
  }
  return `${stockQuantity} in stock`;
}
