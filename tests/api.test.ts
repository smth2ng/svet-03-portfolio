import { test } from "node:test";
import assert from "node:assert/strict";
import { readJsonBody, RequestBodyError, isSameOrigin } from "../src/lib/request-body.ts";
import { createDemoStore } from "../src/lib/booking-demo.ts";
const input = { hall:"daylight", date:"2030-01-02", start:10, duration:2 };
const now=Date.parse("2030-01-01T08:00:00Z");
const request=(body:string,type="application/json")=>new Request("http://localhost",{method:"POST",headers:{"Content-Type":type},body});
test("принимается JSON",async()=>assert.deepEqual(await readJsonBody(request('{"value":1}')),{value:1}));
test("отклоняются неверный тип и повреждённый JSON",async()=>{
  await assert.rejects(readJsonBody(request("x","text/plain")),(e:unknown)=>e instanceof RequestBodyError&&e.status===415);
  await assert.rejects(readJsonBody(request("{")),(e:unknown)=>e instanceof RequestBodyError&&e.status===400);
});
test("ограничение тела в байтах без Content-Length",async()=>{
  await assert.rejects(readJsonBody(request(JSON.stringify("я".repeat(1100)))),(e:unknown)=>e instanceof RequestBodyError&&e.status===413);
});
test("демохранилище блокирует пересечение, допускает смежность",()=>{
  const store=createDemoStore();
  const first=store.create(input,2200,now);
  assert("receipt" in first); assert.equal(first.receipt?.total_price,4400);
  assert.deepEqual(store.create(input,2200,now),{error:"conflict"});
  assert("receipt" in store.create({...input,start:12},2200,now));
  assert("receipt" in store.create({...input,hall:"blank"},2800,now));
  assert.equal(store.availability("daylight",input.date,now).length,2);
});
test("отдельные экземпляры демохранилища и удаление прошедших дат",()=>{
  const a=createDemoStore(), b=createDemoStore();
  a.create(input,2200,now);
  assert.equal(b.availability(input.hall,input.date,now).length,0);
  assert.equal(a.availability(input.hall,input.date,Date.parse("2030-01-03T08:00:00Z")).length,0);
});

test("проверка Origin с портом, протоколом и каноническим адресом",()=>{
  assert(isSameOrigin("http://127.0.0.1:3000","127.0.0.1:3000","http:"));
  assert(!isSameOrigin("http://example.invalid","127.0.0.1:3000","http:"));
  assert(!isSameOrigin("https://127.0.0.1:3000","127.0.0.1:3000","http:"));
  assert(!isSameOrigin(null,"example.com","https:"));
  assert(isSameOrigin("https://example.com","proxy.internal","http:","https://example.com"));
});
