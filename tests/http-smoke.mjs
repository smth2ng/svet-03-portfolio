import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";

const listener=createServer();
await new Promise((resolve,reject)=>{listener.once("error",reject);listener.listen(0,"127.0.0.1",resolve);});
const port=listener.address().port;
await new Promise(resolve=>listener.close(resolve));
const base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{
  env:{...process.env,BOOKING_MODE:"demo",NEXT_PUBLIC_SUPABASE_URL:"",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"",NEXT_PUBLIC_SITE_URL:"",NEXT_TELEMETRY_DISABLED:"1"},
  stdio:["ignore","pipe","pipe"]
});
let output="";
child.stdout.on("data",chunk=>output+=chunk);
child.stderr.on("data",chunk=>output+=chunk);
const stop=async()=>{
  if(child.exitCode!==null||child.signalCode!==null)return;
  const exited=once(child,"exit");child.kill("SIGTERM");await exited;
};
const wait=async()=>{
  for(let i=0;i<60;i++){
    if(child.exitCode!==null)throw new Error(output);
    try { if((await fetch(base,{signal:AbortSignal.timeout(1000)})).ok)return; } catch {}
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  throw new Error("Сервер не запустился: "+output);
};
const future=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const get=(path)=>fetch(base+path,{signal:AbortSignal.timeout(10000)});
const post=(input,origin=base,type="application/json")=>fetch(base+"/api/bookings",{
  method:"POST",headers:{"Content-Type":type,"Origin":origin},body:typeof input==="string"?input:JSON.stringify(input),
  signal:AbortSignal.timeout(10000)
});
try{
  await wait();
  await test("страницы и каталог отдаются из production-сборки",async()=>{
    for(const path of ["/","/halls","/halls/daylight","/halls/blank","/halls/form"]){
      const response=await get(path);assert.equal(response.status,200);assert.match(await response.text(),/СВЕТ/);
    }
    assert.equal((await get("/halls/unknown")).status,404);
    for(const name of ["daylight","daylight-detail","blank","blank-detail","form","form-detail"]){
      const response=await get(`/photos/${name}.jpg`);assert.equal(response.status,200);assert.match(response.headers.get("content-type"),/image\/jpeg/);
    }
  });
  await test("API и запрет кэширования",async()=>{
    const r=await get(`/api/bookings?hall=daylight&date=${future}`);
    assert.equal(r.status,200);assert.equal(r.headers.get("x-booking-mode"),"demo");
    assert.match(r.headers.get("cache-control"),/no-store/);assert.deepEqual(await r.json(),[]);
    assert.equal((await get("/api/bookings?hall=unknown&date="+future)).status,400);
    assert.equal((await get("/api/bookings?hall=daylight&date=2030-02-30")).status,400);
  });
  await test("валидация тела, источника и размера",async()=>{
    const input={hall:"daylight",date:future,start:10,duration:2};
    assert.equal((await post(input,"http://example.invalid")).status,403);
    assert.equal((await post(input,base,"text/plain")).status,415);
    assert.equal((await post("{")).status,400);
    assert.equal((await post({...input,start:"10"})).status,400);
    assert.equal((await post({...input,extra:"x".repeat(3000)})).status,413);
  });
  await test("параллельное бронирование, цена и смежный интервал",async()=>{
    const input={hall:"daylight",date:future,start:10,duration:2};
    const pair=await Promise.all([post(input),post(input)]);
    assert.deepEqual(pair.map(r=>r.status).sort(),[201,409]);
    const receipt=await pair.find(r=>r.status===201).json();assert.equal(receipt.total_price,4400);
    assert.equal((await post({...input,start:12})).status,201);
    const response=await get(`/api/bookings?hall=daylight&date=${future}`);
    assert.equal((await response.json()).length,2);
  });
  await test("админка в локальном режиме недоступна без авторизации",async()=>{
    const r=await fetch(base+"/admin",{redirect:"manual"});assert([307,308].includes(r.status));assert.match(r.headers.get("location"),/\/admin\/login/);
  });
}finally{await stop();}
