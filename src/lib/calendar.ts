export interface CalendarCell {
  date: string | null;
  day: number | null;
  weekday: number;
  weekend: boolean;
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstWeekday = weekdayOf(year, month, 1);
  const count = daysInMonth(year, month);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ date: null, day: null, weekday: i, weekend: i === 0 || i === 6 });
  }

  for (let day = 1; day <= count; day += 1) {
    const weekday = weekdayOf(year, month, day);
    cells.push({
      date: toIsoDate(year, month, day),
      day,
      weekday,
      weekend: weekday === 0 || weekday === 6,
    });
  }

  while (cells.length % 7 !== 0) {
    const weekday = cells.length % 7;
    cells.push({ date: null, day: null, weekday, weekend: weekday === 0 || weekday === 6 });
  }

  return cells;
}

export function formatChipDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(month)}/${Number(day)}`;
}

export function formatLongDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}
