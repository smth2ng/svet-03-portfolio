import { randomUUID } from "node:crypto";
import { validateBooking, overlaps, moscowDate, type BookingInput, type Receipt } from "./booking.ts";

type Stored = { hall: string; date: string; receipt: Receipt };
export function createDemoStore() {
  let records: Stored[] = [];
  return {
    availability(hall: string, date: string, now = Date.now()) {
      records = records.filter(record => record.date >= moscowDate(now));
      return records.filter(record => record.hall === hall && record.date === date)
        .map(({ receipt: { start_at, end_at } }) => ({ start_at, end_at }));
    },
    create(input: BookingInput, rate: number, now = Date.now()) {
      const interval = validateBooking(input, now);
      const slots = this.availability(input.hall, input.date, now);
      if (slots.some(slot => overlaps(+new Date(interval.start_at), +new Date(interval.end_at), +new Date(slot.start_at), +new Date(slot.end_at)))) return { error: "conflict" } as const;
      if (records.length >= 100) return { error: "limit" } as const;
      const receipt: Receipt = { ...interval, id: randomUUID(), total_price: rate * input.duration, status: "pending" };
      records.push({ hall: input.hall, date: input.date, receipt });
      return { receipt } as const;
    },
  };
}

const processStore = createDemoStore();
export function demoStore() { return processStore; }
