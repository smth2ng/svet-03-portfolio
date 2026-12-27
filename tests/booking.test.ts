import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBooking, validateDate, moscowDate, addDays, overlaps, isAvailable, parseBooking, isSlot, isReceipt } from "../src/lib/booking.ts";
const now = Date.parse("2030-01-01T08:00:00Z");
const valid = { hall:"daylight", date: "2030-01-02", start: 10, duration: 2 };
const slot = { start_at: "2030-01-02T07:00:00.000Z", end_at: "2030-01-02T09:00:00.000Z" };
test("минимальная длительность и границы рабочего дня", () => {
  for (const patch of [{duration:1},{start:9},{start:21},{duration:2.5},{start:10.1},{duration:13}]) assert.throws(() => validateBooking({...valid,...patch},now));
  assert.doesNotThrow(() => validateBooking({...valid,start:20},now));
});
test("московское время и длительность", () => assert.deepEqual(validateBooking(valid,now),slot));
test("прошедшее и текущее время", () => {
  for(const start of [10,11]) assert.throws(() => validateBooking({...valid,date:"2030-01-01",start},now));
  assert.doesNotThrow(() => validateBooking({...valid,date:"2030-01-01",start:12},now));
});
test("несуществующие даты", () => {
  for(const date of ["2030-02-30","2030-13-01","2030-1-02","",null]) assert.throws(() => validateDate(date,now));
});
test("предел 180 дней включительно", () => {
  assert.doesNotThrow(() => validateDate(addDays(moscowDate(now),180),now));
  assert.throws(() => validateDate(addDays(moscowDate(now),181),now));
});
test("день в Москве меняется раньше UTC", () => assert.equal(moscowDate(Date.parse("2030-01-01T21:00:00Z")),"2030-01-02"));
test("високосный день", () => assert.doesNotThrow(() => validateDate("2032-02-29",Date.parse("2032-02-01"))));
test("пересечение и смежность", () => {
  assert(overlaps(10,12,11,13)); assert(!overlaps(10,12,12,14));
});
test("проверка доступности интервалов", () => {
  assert(!isAvailable(valid.date,10,2,[slot],now));
  assert(!isAvailable(valid.date,11,2,[slot],now));
  assert(isAvailable(valid.date,12,2,[slot],now));
  assert(!isAvailable(valid.date,21,2,[],now));
  assert(!isAvailable(valid.date,9,1,[],now));
});
test("проверка неизвестного тела запроса", () => {
  for(const input of [null, [], {}, {...valid,hall:"unknown"}, {...valid,start:"10"}, {...valid,date:null}]) assert.throws(() => parseBooking(input,now));
  assert.deepEqual(parseBooking(valid,now),valid);
});
test("проверка формата ответа", () => {
  assert(isSlot(slot)); assert(!isSlot({start_at:"bad",end_at:"bad"}));
  assert(!isSlot({...slot,end_at:slot.start_at}));
  assert(isReceipt({...slot,id:"demo",total_price:4400,status:"pending"}));
  assert(!isReceipt({...slot,id:"demo",total_price:-1,status:"pending"}));
});
