export function parseLocalDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year!, month! - 1, day!);
  if (date.getFullYear() !== year || date.getMonth() !== month! - 1 || date.getDate() !== day) return null;
  return date;
}

export function localDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(value: string, amount: number): string {
  const date = parseLocalDate(value);
  if (!date) throw new Error(`Invalid date: ${value}`);
  date.setDate(date.getDate() + amount);
  return localDateStr(date);
}

export function subtractDays(value: string, amount: number): string {
  return addDays(value, -amount);
}

export function daysBetween(start: string, end: string): number {
  const startDate = parseLocalDate(start);
  const endDate = parseLocalDate(end);
  if (!startDate || !endDate) throw new Error(`Invalid date range: ${start} to ${end}`);
  const milliseconds = endDate.getTime() - startDate.getTime();
  return Math.round(milliseconds / 86_400_000);
}
