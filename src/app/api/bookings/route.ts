import { NextRequest, NextResponse } from "next/server";
import { configured, database } from "@/lib/supabase";
import { parseBooking, validateDate, isSlot, isReceipt } from "@/lib/booking";
import { getHall } from "@/data/rooms";
import { demoStore } from "@/lib/booking-demo";
import { readJsonBody, RequestBodyError, isSameOrigin } from "@/lib/request-body";

export const dynamic = "force-dynamic";
function demoEnabled() { return process.env.BOOKING_MODE === "demo"; }
function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: {
    "Cache-Control": "no-store",
    "X-Booking-Mode": demoEnabled() ? "demo" : "supabase",
  } });
}
function fail(error: string, status: number) { return json({error},status); }
const unavailable = () => fail("Расписание пока не подключено.",503);
const conflict = () => fail("Этот интервал уже занят. Выберите другое время.",409);

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  const hall = getHall(req.nextUrl.searchParams.get("hall") || "");
  if (!hall) return fail("Неизвестный зал.",400);
  try { validateDate(date); } catch { return fail("Выберите корректную дату в пределах ближайших 180 дней.",400); }
  if (demoEnabled()) return json(demoStore().availability(hall.slug,date));
  if (!configured()) return unavailable();
  try {
    const db = await database();
    const { data, error } = await db.rpc("availability", {hall_slug:hall.slug,day:date});
    if (error || !Array.isArray(data) || !data.every(isSlot)) return fail("Не удалось загрузить расписание.",503);
    return json(data);
  } catch { return fail("Не удалось загрузить расписание.",503); }
}
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers.get("origin"),req.headers.get("host"),req.nextUrl.protocol,process.env.NEXT_PUBLIC_SITE_URL)) return fail("Недопустимый запрос.",403);
  let input;
  try { input = parseBooking(await readJsonBody(req)); }
  catch (error) {
    if (error instanceof RequestBodyError) return fail(error.message,error.status);
    return fail(error instanceof Error ? error.message : "Некорректная заявка.",400);
  }
  const hall = getHall(input.hall);
  if (!hall) return fail("Неизвестный зал.",400);
  if (demoEnabled()) {
    const result = demoStore().create(input,hall.hourlyRate);
    if ("error" in result) return result.error === "conflict" ? conflict() : fail("Достигнут лимит тестового расписания.",429);
    return json(result.receipt,201);
  }
  if (!configured()) return unavailable();
  try {
    const db = await database();
    const { data,error } = await db.rpc("create_demo_booking", {hall_slug:input.hall,day:input.date,start_hour:input.start,hours:input.duration});
    if (error) {
      if (error.code === "23P01") return conflict();
      if (error.code === "P0001") return fail("Лимит заявок или недопустимый интервал.",429);
      return fail("Не удалось создать заявку.",503);
    }
    return isReceipt(data) ? json(data,201) : fail("Не удалось получить подтверждение заявки.",503);
  } catch { return fail("Не удалось создать заявку.",503); }
}
