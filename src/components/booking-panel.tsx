"use client";
import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/data/rooms";
import { addDays, moscowDate, isAvailable, isSlot, isReceipt, OPEN_HOUR, CLOSE_HOUR, MIN_DURATION, MAX_ADVANCE_DAYS, type Slot, type Receipt } from "@/lib/booking";

type Schedule = { key: string; slots: Slot[]; error: string; demo: boolean };
const hours = Array.from({length: CLOSE_HOUR - OPEN_HOUR},(_,index)=>OPEN_HOUR+index);
const durations = hours.slice(MIN_DURATION-1).map((_,index)=>index+MIN_DURATION);
const clock = new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",hour:"2-digit",minute:"2-digit"});
function message(value: unknown, fallback: string) {
  return value && typeof value === "object" && "error" in value && typeof value.error === "string" ? value.error : fallback;
}

export function BookingPanel({ slug, rate }: { slug: string; rate: number }) {
  // Avoid a baked-in build date causing a hydration mismatch at midnight.
  const [now,setNow] = useState<number|null>(null);
  const [chosenDate,setChosenDate] = useState("");
  const [chosenStart,setChosenStart] = useState<number|null>(null);
  const [duration,setDuration] = useState(MIN_DURATION);
  const [schedule,setSchedule] = useState<Schedule|null>(null);
  const [refresh,setRefresh] = useState(0);
  const [review,setReview] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [submitError,setSubmitError] = useState("");
  const [receipt,setReceipt] = useState<{value:Receipt;demo:boolean}|null>(null);
  const submitting = useRef(false);
  useEffect(()=>{
    const initial = setTimeout(()=>setNow(Date.now()),0);
    const timer = setInterval(()=>setNow(Date.now()),30000);
    return ()=>{clearTimeout(initial);clearInterval(timer);};
  },[]);
  const today = now === null ? "" : moscowDate(now);
  const date = chosenDate || today;
  const maxDate = today ? addDays(today,MAX_ADVANCE_DAYS) : "";
  const key = `${slug}:${date}:${refresh}`;
  useEffect(()=>{
    if (!date) return;
    const controller = new AbortController();
    const params = new URLSearchParams({hall:slug,date});
    async function load() {
      try {
        const response = await fetch(`/api/bookings?${params}`,{signal:controller.signal,cache:"no-store"});
        const data:unknown = await response.json();
        if (!response.ok || !Array.isArray(data) || !data.every(isSlot)) throw new Error(message(data,"Не удалось загрузить расписание."));
        if (!controller.signal.aborted) setSchedule({key,slots:data,error:"",demo:response.headers.get("X-Booking-Mode")==="demo"});
      } catch(error) {
        if (!controller.signal.aborted) setSchedule({key,slots:[],error:error instanceof Error?error.message:"Ошибка сети.",demo:false});
      }
    }
    void load();
    return ()=>controller.abort();
  },[date,key,slug]);
  const current = schedule?.key===key ? schedule : null;
  const ready = Boolean(current && !current.error && now !== null);
  const available = (hour:number,length:number) => ready && isAvailable(date,hour,length,current!.slots,now!);
  const availableStarts = hours.filter(hour=>available(hour,duration));
  const start = chosenStart !== null && availableStarts.includes(chosenStart) ? chosenStart : availableStarts[0] ?? null;
  const canBook = start!==null && ready && !busy;
  const selectionKey = `${key}:${start}:${duration}`;
  function resetReview() { setReview(null);setSubmitError(""); }
  async function submit() {
    if (!canBook || review!==selectionKey || submitting.current || start===null) return;
    submitting.current=true;setBusy(true);setSubmitError("");
    try {
      const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({hall:slug,date,start,duration})});
      const data:unknown=await response.json();
      if (!response.ok || !isReceipt(data)) throw new Error(message(data,"Не удалось создать заявку."));
      setReceipt({value:data,demo:response.headers.get("X-Booking-Mode")==="demo"});
      setReview(null);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Ошибка сети.");
      setReview(null);setRefresh(value=>value+1);
    } finally { submitting.current=false;setBusy(false); }
  }
  if(receipt) {
    const {value,demo}=receipt;
    return <section className="booking-panel" aria-live="polite">
      <h3>Заявка создана</h3>
      <p>Номер: {value.id}</p>
      <p>{slug.toUpperCase()} · {moscowDate(+new Date(value.start_at))} · {clock.format(new Date(value.start_at))}–{clock.format(new Date(value.end_at))}</p>
      <p>{formatPrice(value.total_price)} ₽</p>
      <p>{demo?"Локальная тестовая заявка. Данные не отправляются в Supabase и сбрасываются при перезапуске.":"Ожидает подтверждения администратора. Это тестовая заявка."}</p>
      <button className="button" onClick={()=>{setReceipt(null);setRefresh(v=>v+1);}}>Вернуться к расписанию</button>
    </section>;
  }
  return <section className="booking-panel" aria-labelledby="booking-title">
    <h3 id="booking-title">Выбрать время</h3>
    <p>Только тестовые заявки. Реальные услуги не оказываются.</p>
    {current?.demo && <p className="booking-local">Локальный деморежим · данные временные</p>}
    <fieldset disabled={busy || !today}>
      <legend className="visually-hidden">Параметры бронирования</legend>
      <label>Дата съёмки<input type="date" min={today||undefined} max={maxDate||undefined} value={date} onChange={event=>{setChosenDate(event.target.value);setChosenStart(null);resetReview();}} required/></label>
      <p>Москва · 10:00–22:00 · от 2 часов</p>
      {!current && <p role="status">Загрузка расписания…</p>}
      {current?.error && <div role="alert"><p>{current.error}</p><button type="button" onClick={()=>setRefresh(v=>v+1)}>Повторить загрузку</button></div>}
      <div className="hour-grid" aria-label="Расписание по часам">
        {hours.map(hour=><span key={hour} className={ready&&!available(hour,1)?"occupied":start!==null&&hour>=start&&hour<start+duration?"selected":""}>{hour}:00 {ready?(available(hour,1)?"свободно":"недоступно"):"—"}</span>)}
      </div>
      <label>Длительность<select value={duration} onChange={e=>{setDuration(+e.target.value);resetReview();}}>{durations.map(value=><option key={value} value={value}>{value} ч</option>)}</select></label>
      <label>Начало<select value={start??""} disabled={!ready||availableStarts.length===0} onChange={event=>{setChosenStart(+event.target.value);resetReview();}}>
        {start===null&&<option value="">Нет свободного интервала</option>}
        {hours.slice(0,-1).map(hour=><option key={hour} value={hour} disabled={!available(hour,duration)}>{hour}:00</option>)}
      </select></label>
    </fieldset>
    <p>Расчёт: {formatPrice(rate*duration)} ₽. Итог проверяется сервером.</p>
    {submitError&&<p role="alert">{submitError}</p>}
    {ready&&start===null&&<p role="status">Нет свободного интервала. Выберите другую дату или длительность.</p>}
    {review===selectionKey&&start!==null?<div className="booking-review">
      <h3>Тестовая заявка</h3><p>{slug.toUpperCase()} · {date} · {start}:00–{start+duration}:00 · {formatPrice(rate*duration)} ₽</p>
      <p>Имя: Тестовый гость. Настоящие персональные данные не нужны.</p>
      <button className="button" disabled={!canBook} onClick={submit}>{busy?"Отправка…":"Отправить тестовую заявку"}</button>
      <button type="button" disabled={busy} onClick={()=>setReview(null)}>Изменить параметры</button>
    </div>:<button className="button" disabled={!canBook} onClick={()=>setReview(selectionKey)}>К заявке</button>}
  </section>;
}
