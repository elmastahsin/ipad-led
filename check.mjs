// Runs every module in the real worker.js with a fake browser: node check.mjs
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const API = {
  "list=altin": '{"success":true,"data":{"GA":{"satis":"6036","yon":"moneyUp"}}}',
  "list=doviz": '{"success":true,"data":{"USD":{"satis":"51.6809","yon":"moneyUp"},"EUR":{"satis":"55.2","yon":"moneyDown"}}}',
  seismicportal: '{"features":[{"properties":{"mag":3.6,"time":"2026-12-29T07:38:46.0Z","lat":38.6912,"lon":36.4568}}]}',
  coingecko: '{"bitcoin":{"usd":48283,"usd_24h_change":0.19},"ethereum":{"usd":1548.65,"usd_24h_change":-1}}',
  aladhan: '{"data":{"timings":{"Fajr":"06:32","Sunrise":"08:03","Dhuhr":"12:56","Asr":"15:17 (+03)","Maghrib":"17:39","Isha":"19:04"}}}'
};

API["open-meteo"] = '{"current":{"temperature_2m":-0.4,"weather_code":3,"is_day":1},"daily":{"temperature_2m_max":[5.4],"temperature_2m_min":[-12.2]}}';

function run(id, online) {
  const height = id === "clock" ? 27 : 16;
  let frame, logs = [];
  const box = { location: { search: `?${id}&${height}` }, console: { log: (t) => logs.push(t) }, setInterval() {}, postMessage: (p) => (frame = Buffer.from(p).toString("hex")) };
  box.self = box;
  box.importScripts = (f) => vm.runInContext(read(f), box);
  box.XMLHttpRequest = class {
    open(_, url) { this.url = url; }
    send() {
      const key = Object.keys(API).find((k) => this.url.startsWith("https:") && this.url.includes(k));
      if (key && !online) throw new Error("offline");
      this.status = 200;
      this.responseText = key ? API[key] : read(this.url);
    }
  };
  vm.runInContext(read("worker.js"), vm.createContext(box));
  return { box, logs, frame: () => frame, blank: "121212ff".repeat(64 * height * 9) };
}

for (const id of readdirSync(new URL("modules/", import.meta.url)).filter((f) => f !== "LICENSE")) {
  const on = run(id, true), off = run(id, false);
  assert.deepEqual(on.logs, [], id);
  assert.notEqual(on.frame(), on.blank, id + " draws nothing");
  assert.notEqual(off.frame(), on.blank, id + " draws nothing offline");
  for (const { id: action } of JSON.parse(read(`modules/${id}/manifest.json`)).actions ?? []) on.box.onmessage({ data: action });
  assert.deepEqual(on.logs, [], id + " actions");
  // In the app's own font this is 17; the modules are laid out for that.
  assert.equal(on.box.textWidth("GRAM", 1), 16);
  assert.equal(on.box.textWidth("", 1), 0);
  if (id === "clock") for (let d = 0; d < 7 * 366; d++) {
    const text = on.box.dateText(new Date(2027, 0, 1 + d));
    assert.ok(text && on.box.textWidth(text, 1) <= 64, "date too wide: " + text);
  }
  if (id === "weather") for (const [value, text] of [[-0.4, "0"], [-12.2, "-12"], [21.5, "22"]]) assert.equal(on.box.degrees(value), text);
  if (id === "currency") assert.equal(on.box.price("51.6809"), "51,68");
  if (id === "prayer") {
    assert.ok(on.box.next(Date.now()), "no next prayer, whatever the hour");
    const { data } = JSON.parse(API.aladhan), at = (h, m) => new Date(2027, 0, 5, h, m).getTime();
    on.box.times = on.box.parse(data.timings, new Date(2027, 0, 5));
    assert.equal(on.box.next(at(13, 0)).name, "İKİNDİ");
    assert.equal(on.box.next(at(13, 0)).at, at(15, 17));
    assert.equal(on.box.next(at(19, 4)), undefined);
    assert.equal(on.box.left(at(15, 17) - at(13, 0)), "2 SA 17 DK");
    assert.equal(on.box.left(1000), "1 DK");
  }
  if (id === "earthquake") {
    assert.ok(Math.abs(on.box.quake.km - 340) < 5, "distance " + on.box.quake.km);
    for (const minutes of [0, 59, 60, 1439, 1440, 99999]) assert.ok(25 + on.box.textWidth(on.box.ago(minutes * 60000), 1) <= 64);
  }
  if (id === "crypto") assert.equal(on.box.dollars(1234567.4), "$1,234,567");
  if (id === "focus") {
    const phase = (ms) => on.box.phase(ms, 1500000, 300000);
    assert.equal(on.box.clock(phase(0).left), "25:00");
    assert.equal(phase(1499999).name, "work");
    assert.equal(on.box.clock(phase(1500000).left), "05:00");
    assert.equal(phase(1800000), null);
  }
  if (id === "year") {
    const count = (...d) => ({ ...on.box.count(new Date(...d)) });
    assert.deepEqual(count(2026, 11, 29, 23, 59), { past: 362, left: 3 });
    assert.deepEqual(count(2027, 0, 1), { past: 0, left: 365 });
    assert.deepEqual(count(2028, 11, 31), { past: 365, left: 1 });
  }
  if (id === "music") {
    on.box.onmessage({ data: { title: "Şarkı – “Café” 🎵 日本", artist: "x".repeat(60) } });
    assert.equal(on.box.song.title, 'Şarkı - "Café"');
    for (const ms of [0, 5000, 99999]) on.box.draw(on.box.song, ms);
    assert.deepEqual(on.logs, []);
  }
  console.log("ok", id);
}

const { stateAfter, overall } = await import("./scripts/agent-status.mjs");
const after = (name, before, more) => stateAfter({ hook_event_name: name, ...more }, before);
assert.equal(after("UserPromptSubmit"), "working");
assert.equal(after("PermissionRequest", "working"), "waiting");
assert.equal(after("PermissionRequest", "working", { agent_id: "a" }), "waiting a");
assert.equal(after("PostToolUse", "waiting a", { agent_id: "a" }), "working");
assert.equal(after("PostToolUse", "waiting a", { agent_id: "b" }), undefined);
assert.equal(after("Interrupt", "working"), null);
assert.equal(after("PreToolUse", "working", { tool_name: "AskUserQuestion" }), "waiting");
assert.equal(after("PostToolUse", "waiting"), "working");
assert.equal(after("PostToolUse", "working"), undefined);
assert.equal(after("PostToolUse", "waiting", { agent_id: "a" }), undefined);
assert.equal(after("Stop", "working"), "done");
assert.equal(after("SessionEnd", "done"), null);
assert.equal(overall([{ state: "done", at: 0 }, { state: "waiting", at: 0 }, { state: "working", at: 0 }], 1000), "waiting");
assert.equal(overall([{ state: "done", at: 0 }], 6 * 60e3), null);
console.log("ok agent-status");

const LedCrypto = vm.runInThisContext(read("extension/crypto.js") + ";LedCrypto");
const code = LedCrypto.newCode(), a = await LedCrypto.open(code), b = await LedCrypto.open(LedCrypto.newCode());
assert.equal(LedCrypto.clean(" " + code.toLowerCase().match(/.{4}/g).join("-")), code);
assert.equal(LedCrypto.clean("ABC"), null);
assert.match(a.url, /^https:\/\/ntfy\.sh\/[0-9a-f]{40}$/);
assert.notEqual(a.url, b.url);
assert.notEqual(a.url, a.agentUrl);
const song = { at: 1, title: "Şarkı 🎵 " + "ü".repeat(110), artist: "x".repeat(60), end: null };
const sealed = await LedCrypto.seal(a.key, song);
assert.ok(sealed.length < 4096 && !atob(sealed).includes("xxx"));
assert.equal(sealed.length, (await LedCrypto.seal(a.key, { at: 1, title: "a", artist: "b", end: null })).length);
assert.deepEqual(await LedCrypto.unseal(a.key, sealed), song);
await assert.rejects(LedCrypto.unseal(b.key, sealed));
console.log("ok crypto");
