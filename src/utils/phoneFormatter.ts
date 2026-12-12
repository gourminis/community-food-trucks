/**
 * Standard US Phone Number Formatter & Input Mask Utility
 */

export function cleanPhoneNumber(val: string): string {
  if (!val) return '';
  return val.replace(/\D/g, '').slice(0, 10);
}

export function formatPhoneNumber(val: string): string {
  const digits = cleanPhoneNumber(val);
  if (!digits) return '';

  if (digits.length <= 3) {
    return `(${digits}`;
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  }
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
}

export function isValidUSPhone(val: string): boolean {
  const digits = cleanPhoneNumber(val);
  return digits.length === 10;
}
