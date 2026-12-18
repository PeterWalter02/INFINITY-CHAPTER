export function compactIsbn(value: string) {
  return value.replace(/[\s\p{Dash_Punctuation}]/gu, "").toUpperCase();
}

function isbn13Digit(prefix: string) {
  const sum = Array.from(prefix).reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return String((10 - sum % 10) % 10);
}

// Store equivalent ISBN-10 and ISBN-13 values under the same key.
export function normalizeIsbn(value: string) {
  const isbn = compactIsbn(value);
  if (/^(978|979)\d{10}$/.test(isbn)) return isbn13Digit(isbn.slice(0, -1)) === isbn.at(-1) ? isbn : undefined;
  if (!/^\d{9}[\dX]$/.test(isbn)) return;
  const sum = Array.from(isbn).reduce((total, digit, index) => total + (digit === "X" ? 10 : Number(digit)) * (10 - index), 0);
  if (sum % 11 === 0) {
    const prefix = `978${isbn.slice(0, 9)}`;
    return prefix + isbn13Digit(prefix);
  }
}

export function legacyIsbn(isbn: string) {
  if (!isbn.startsWith("978")) return;
  const prefix = isbn.slice(3, 12);
  const sum = Array.from(prefix).reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const digit = (11 - sum % 11) % 11;
  return prefix + (digit === 10 ? "X" : String(digit));
}
