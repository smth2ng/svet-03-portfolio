import { getHall } from "../data/rooms.ts";

export const OPEN_HOUR = 10;
export const CLOSE_HOUR = 22;
export const MIN_DURATION = 2;
export const MAX_ADVANCE_DAYS = 180;

export type Slot = { start_at: string; end_at: string };
export type BookingInput = { hall: string; date: string; start: number; duration: number };
export type Receipt = Slot & { id: string; total_price: number; status: "pending" };

export function moscowDate(now = Date.now()) {
  const values = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(now));
  const part = (type: Intl.DateTimeFormatPartTypes) => values.find(p => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function validateDate(date: unknown, now = Date.now()): asserts date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Некорректная дата.");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) throw new Error("Некорректная дата.");
  const today = moscowDate(now);
  if (date < today || date > addDays(today, MAX_ADVANCE_DAYS)) throw new Error("Выберите дату в пределах ближайших 180 дней.");
}

export function validateBooking(input: { date: string; start: number; duration: number }, now = Date.now()): Slot {
  if (!input || typeof input !== "object") throw new Error("Некорректная заявка.");
  const { date, start, duration } = input;
  validateDate(date, now);
  if (!Number.isInteger(start) || !Number.isInteger(duration) ||
      duration < MIN_DURATION || start < OPEN_HOUR || start + duration > CLOSE_HOUR) {
    throw new Error("Выберите интервал от 2 часов в пределах 10:00–22:00.");
  }
  const begin = new Date(`${date}T${String(start).padStart(2, "0")}:00:00+03:00`);
  if (+begin <= now) throw new Error("Нельзя бронировать в прошлом.");
  return { start_at: begin.toISOString(), end_at: new Date(+begin + duration * 3600000).toISOString() };
}

export function parseBooking(input: unknown, now = Date.now()): BookingInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Некорректная заявка.");
  const { hall, date, start, duration } = input as Record<string, unknown>;
  if (typeof hall !== "string" || !getHall(hall) ||
      typeof date !== "string" || typeof start !== "number" || typeof duration !== "number") {
    throw new Error("Некорректные данные заявки.");
  }
  const booking = { hall, date, start, duration };
  validateBooking(booking, now);
  return booking;
}

export function overlaps(a: number, b: number, c: number, d: number) {
  return a < d && c < b;
}

export function isAvailable(date: string, hour: number, length: number, slots: readonly Slot[], now: number) {
  if (!Number.isInteger(hour) || !Number.isInteger(length) || hour < OPEN_HOUR || length < 1 || hour + length > CLOSE_HOUR) return false;
  try { validateDate(date, now); } catch { return false; }
  const begin = +new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+03:00`);
  return begin > now && !slots.some(slot => overlaps(begin, begin + length * 3600000, +new Date(slot.start_at), +new Date(slot.end_at)));
}

export function isSlot(value: unknown): value is Slot {
  if (!value || typeof value !== "object") return false;
  const { start_at, end_at } = value as Record<string, unknown>;
  return typeof start_at === "string" && typeof end_at === "string" &&
    Number.isFinite(Date.parse(start_at)) && Date.parse(end_at) > Date.parse(start_at);
}

export function isReceipt(value: unknown): value is Receipt {
  if (!isSlot(value)) return false;
  const { id, total_price, status } = value as Receipt;
  return typeof id === "string" && id.length > 0 && Number.isSafeInteger(total_price) && total_price > 0 && status === "pending";
}
