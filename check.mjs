// Runs every module in the real worker.js with a fake browser: node check.mjs
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const API = {
  "list=altin": '{"success":true,"data":{"GA":{"satis":"6036","yon":"moneyUp"}}}',
  "list=doviz": '{"success":true,"data":{"USD":{"satis":"51.6809","yon":"moneyUp"},"EUR":{"satis":"55.2","yon":"moneyDown"}}}',
  seismicportal: '{"features":[{"properties":{"mag":3.6,"time":"2026-12-29T07:38:46.0Z","lat":38.6912,"lon":36.4568}}]}',
  coingecko: '{"bitcoin":{"usd":48283,"usd_24h_change":0.19},"ethereum":{"usd":1548.65,"usd_24h_change":-1}}'
};

API["open-meteo"] = '{"current":{"temperature_2m":-0.4,"weather_code":3,"is_day":1},"daily":{"temperature_2m_max":[5.4],"temperature_2m_min":[-12.2],"sunrise":[1798520580],"sunset":[1798555140]}}';

function run(id, online) {
  const height = id === "clock" ? 27 : id === "scene" ? "51&68" : 16;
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
  return { box, logs, frame: () => frame, blank: "121212ff".repeat(id === "scene" ? 204 * 153 : 64 * height * 9) };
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
  if (id === "earthquake") {
    assert.ok(Math.abs(on.box.quake.km - 340) < 5, "distance " + on.box.quake.km);
    for (const minutes of [0, 59, 60, 1439, 1440, 99999]) assert.ok(25 + on.box.textWidth(on.box.ago(minutes * 60000), 1) <= 64);
  }
  if (id === "crypto") assert.equal(on.box.dollars(1234567.4), "$1,234,567");
  if (id === "earthquake") {
    const { box } = on, now = Date.now();
    const quiet = (mag, hours) => { box.quake = { mag, km: 1, at: now - hours * 3600000 }; return box.quiet(); };
    assert.deepEqual([quiet(3.9, 1), quiet(4, 1), quiet(6, 25)], [true, false, true]);
    for (let t = 0; t < 12000; t += 100) box.draw({ mag: 9.5, km: 1, at: 0 }, t);
  }
  if (id === "crypto") {
    assert.equal(on.box.dollars(0.747), "$0.75");
    for (let t = 0; t < 10000; t += 100) on.box.draw(on.box.prices, t);
  }
  if (id === "meeting") {
    const { box } = on, m = 60000;
    assert.equal(box.next([10 * m, 60 * m], 14 * m), 10 * m);
    assert.equal(box.next([10 * m, 60 * m], 15 * m), 60 * m);
    assert.equal(box.next([], 0), undefined);
    assert.deepEqual([61 * m, 59.5 * m, 1, 0, -m].map(box.left).join(), "1 SAAT,1 SAAT,1 DK,ŞİMDİ,ŞİMDİ");
    for (const minutes of [60, 12, 3, 0, -3]) box.draw(minutes * m, 0);
  }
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
  if (id === "scene") {
    const { box } = on, midnight = new Date(2027, 0, 5).getTime(), hour = 3600000;
    // Full moon on 22 January 2027, new moon on 7 January 2027
    assert.ok(Math.abs(box.moon(Date.UTC(2027, 0, 22, 12)) - 0.5) < 0.04 && Math.min(box.moon(Date.UTC(2027, 0, 7, 20)), 1 - box.moon(Date.UTC(2027, 0, 7, 20))) < 0.04);
    assert.deepEqual({ ...box.light(midnight + 12 * hour, { rise: midnight + 8 * hour, set: midnight + 18 * hour }) }, { day: 1, glow: 0 });
    assert.deepEqual({ ...box.light(midnight + 8 * hour, { rise: midnight + 8 * hour, set: midnight + 18 * hour }) }, { day: 0.5, glow: 1 });
    assert.equal(box.money("5967.4", 0), "5.967");
    const sum = (n) => box.floors(n).reduce((a, b) => a + b, 0), empty = sum(0), most = box.SITES.length;
    for (const n of [1, 7, 40, most]) assert.equal(sum(n), empty + n);
    assert.equal(sum(most + 50), empty + most);
    assert.ok(Math.max(...box.floors(most)) <= 9 && new Set(box.floors(most)).size > 2);
    for (const built of [0, 1, 30, 500]) for (const degisim of ["+9", "-9", "", undefined]) for (const h of [0, 13]) box.draw({ gold: { satis: "1", degisim } }, { agent: null, music: { title: "A", artist: "" }, off: [], built }, { city: "X" }, new Date(2027, 0, 1, h).getTime());
    assert.equal(box.fit("Let It Be"), "Let It Be");
    const long = box.fit("A very long song title that never ends (Official Video)");
    assert.ok(long.endsWith("..") && box.textWidth(long, 1) <= 66, long);
    // Every weather, hour and mood draws, with and without data
    for (const code of [0, 1, 2, 3, 45, 51, 63, 65, 73, 82, 86, 95]) for (const h of [0, 7, 12, 18, 23]) for (const state of ["working", "waiting", "done", null])
      box.draw({ weather: { now: -3, code, rise: midnight + 8 * hour, set: midnight + 18 * hour } }, { agent: state && { state }, music: code % 2 ? { title: "A" } : null, off: [] }, { city: "X" }, midnight + h * hour);
    for (const minutes of [31, 30, 12, 4, 0, -4]) for (const agent of [null, { state: "waiting", ask: "plan" }]) for (const h of [12, 21]) for (let t = 0; t < 40000; t += 9900)
      box.draw({}, { agent, music: null, off: [], meeting: midnight + h * hour + minutes * 60000 }, { city: "X" }, midnight + h * hour + t);
    assert.equal(box.act({ music: true, ask: "question" }, "waiting", 0).name, "question");
    assert.equal(box.act({ music: true }, "working", 0).name, "dance");
    assert.ok(box.headlines({}, { built: 7, off: [] }, {}, midnight).some(([text]) => text === "BUGÜN 7 İŞ"));
    const lines = box.headlines({ rates: { USD: { satis: "51.6809" }, EUR: { satis: "155.2" } }, crypto: { bitcoin: { usd: 148283.4 }, ethereum: { usd: 1 }, solana: { usd: 1 } } }, { off: [] }, {}, midnight).map(([text]) => text);
    assert.deepEqual([...lines], ["$51,68 €155,20", "BTC $148,283"]);
    for (const line of lines) assert.equal(box.fit(line), line);
    for (const action of ["poke", "launch"]) {
      const before = on.frame();
      box.onmessage({ data: action });
      assert.notEqual(on.frame(), before, action);
    }
    // Every act at every moment of it
    for (const h of [12, 21]) for (let t = 0; t < 100000; t += 3300) for (const agent of [{ state: "working" }, { state: "done", at: 0 }, null, { state: "waiting", ask: "question" }, { state: "waiting", ask: "plan" }])
      for (const music of [null, { title: "A" }]) if (!music || t < 20000) box.draw({}, { agent, music, off: [], built: 5 }, { city: "X" }, midnight + h * hour + t);
    box.draw({}, { agent: null, music: null, off: [] }, { city: "X" }, midnight);
  }
  if (id === "music") {
    on.box.onmessage({ data: { title: "Şarkı – “Café” 🎵 日本", artist: "x".repeat(60) } });
    assert.equal(on.box.song.title, 'Şarkı - "Café"');
    for (const app of ["youtube", "ytmusic", undefined, "other"]) {
      on.box.clear();
      on.box.draw({ title: "", artist: "", app }, 0);
      const red = on.box.LEDS.data.slice(0, 192 * 21 * 4).some((v, i, all) => i % 4 === 0 && v === 255 && all[i + 1] < 20);
      assert.equal(red, app === "youtube" || app === "ytmusic", "logo " + app);
    }
    for (const ms of [0, 5000, 99999]) on.box.draw(on.box.song, ms);
    assert.deepEqual(on.logs, []);
  }
  console.log("ok", id);
}

const { stateAfter, overall } = await import("./scripts/agent-status.mjs");
const after = (name, before, more) => stateAfter({ hook_event_name: name, ...more }, before);
assert.equal(after("UserPromptSubmit"), "working");
assert.equal(after("PermissionRequest", "working"), "waiting - permission");
assert.equal(after("PermissionRequest", "working", { agent_id: "a" }), "waiting a permission");
assert.equal(after("PostToolUse", "waiting a permission", { agent_id: "a" }), "working");
assert.equal(after("PostToolUse", "waiting a permission", { agent_id: "b" }), undefined);
assert.equal(after("Interrupt", "working"), null);
assert.equal(after("PreToolUse", "working", { tool_name: "AskUserQuestion" }), "waiting - question");
assert.equal(after("PostToolUse", "waiting - plan"), "working");
assert.equal(after("PostToolUse", "working"), undefined);
assert.equal(after("PostToolUse", "waiting - plan", { agent_id: "a" }), undefined);
assert.equal(after("Stop", "working"), "done");
assert.equal(after("SessionEnd", "done"), null);
assert.equal(overall([{ state: "done", at: 0 }, { state: "waiting", at: 0 }, { state: "working", at: 0 }], 1000), "waiting");
assert.equal(overall([{ state: "done", at: 0 }], 6 * 60e3), null);
console.log("ok agent-status");

{
  // A day of the gold module, which asks every two minutes by itself, also while the source refuses
  for (const status of [200, 429]) {
    const { box } = run("tr-gold-price", true);
    let asked = 0, now = Date.now();
    box.XMLHttpRequest = class { open() {} send() { asked++; this.status = status; this.responseText = API["list=altin"]; } };
    box.Date = class extends Date { static now() { return now; } };
    vm.runInContext("Date = this.Date", box);
    for (let t = 0; t < 86400; t += 30) { now += 30000; box.render({}); }
    assert.ok(asked <= 290 && asked > 200, `gold asks ${asked} times a day`);
  }
  console.log("ok request limit");
}

{
  // genelpara.com refuses: the coins stand in, until it answers again
  const coins = '{"bitcoin":{"usd":50000,"eur":40000,"try":2000000},"pax-gold":{"usd":3000,"try":311035,"try_24h_change":-1,"usd_24h_change":1}}';
  for (const id of ["tr-gold-price", "currency", "scene"]) {
    const { box, logs } = run(id, false);
    let now = Date.now(), refuses = true;
    box.XMLHttpRequest = class {
      open(_, url) { this.url = url; }
      send() {
        const own = this.url.includes("genelpara"), key = Object.keys(API).find((k) => this.url.includes(k));
        this.status = own && refuses ? 429 : 200;
        this.responseText = own ? API[key].replace('"USD"', '"GA":{"satis":"6036","yon":"moneyUp"},"USD"') : this.url.includes("coingecko") ? coins : API[key];
      }
    };
    box.Date = class extends Date { static now() { return now; } };
    vm.runInContext("Date = this.Date", box);
    logs.length = 0;
    const later = () => { for (let i = 0; i < 1200; i++) { now += 1000; box.load({ lat: "1", lon: "1" }); } };
    const gold = () => (id === "scene" ? box.data.gold : box.cachedData.GA), rates = () => (id === "scene" ? box.data.rates : box.rates);
    later();
    if (id !== "currency") assert.ok(gold().about && Math.round(gold().satis) === 10000);
    if (id !== "tr-gold-price") assert.deepEqual([rates().USD.satis, rates().EUR.satis], [40, 50]);
    refuses = false;
    later();
    if (id !== "currency") assert.equal(gold().satis, "6036");
    if (id !== "tr-gold-price") assert.equal(rates().USD.satis, "51.6809");
    refuses = true;
    later();
    if (id !== "currency") assert.equal(gold().satis, "6036", "an old real price stays");
    assert.deepEqual(logs, []);
  }
  console.log("ok spare prices");
}

const LedCalendar = vm.runInThisContext(read("extension/calendar.js") + ";LedCalendar");
{
  const event = (...lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n"), IST = ";TZID=Europe/Istanbul:", NY = ";TZID=America/New_York:";
  const list = (from, to, ...parts) => LedCalendar.starts(["BEGIN:VCALENDAR", "X-WR-CALNAME:me@example.com", ...parts, "END:VCALENDAR"].join("\r\n"), Date.parse(from), Date.parse(to)).map((t) => new Date(t).toISOString().slice(0, 16));
  const week = (...lines) => list("2027-01-04T00:00Z", "2027-01-18T00:00Z", event("UID:a", ...lines));
  assert.deepEqual(week("DTSTART:20270105T130000Z"), ["2027-01-05T13:00"]);
  assert.deepEqual(week("DTSTART" + IST + "20270105T130000"), ["2027-01-05T10:00"]);
  assert.deepEqual(week("DTSTART;VALUE=DATE:20270105"), []);
  for (const line of ["STATUS:CANCELLED", "TRANSP:TRANSPARENT", 'ATTENDEE;CN="A: B; C";PARTSTAT=DECLINED:mailto:me@exam\r\n ple.com']) assert.deepEqual(week("DTSTART:20270105T130000Z", line), [], line);
  assert.equal(week("DTSTART:20270105T130000Z", "ATTENDEE;PARTSTAT=DECLINED:mailto:other@example.com").length, 1);
  // A stand-up on workdays that began long ago, once skipped and once moved
  const standUp = event("UID:s", "DTSTART" + IST + "20240101T093000", "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "EXDATE" + IST + "20270105T093000");
  const moved = event("UID:s", "RECURRENCE-ID" + IST + "20270106T093000", "DTSTART" + IST + "20270106T110000");
  assert.deepEqual(list("2027-01-04T00:00Z", "2027-01-10T00:00Z", standUp, moved), ["2027-01-04T06:30", "2027-01-06T08:00", "2027-01-07T06:30", "2027-01-08T06:30"]);
  // Every other week, until, count, the second Tuesday, the last Friday, yearly, and summer time abroad
  assert.deepEqual(list("2027-01-01T00:00Z", "2027-02-15T00:00Z", event("UID:b", "DTSTART:20270105T100000Z", "RRULE:FREQ=WEEKLY;INTERVAL=2")), ["2027-01-05T10:00", "2027-01-19T10:00", "2027-02-02T10:00"]);
  assert.equal(list("2027-01-01T00:00Z", "2027-02-15T00:00Z", event("UID:c", "DTSTART:20270105T100000Z", "RRULE:FREQ=DAILY;UNTIL=20270108T100000Z")).length, 4);
  assert.deepEqual(list("2027-01-07T00:00Z", "2027-02-15T00:00Z", event("UID:d", "DTSTART:20270105T100000Z", "RRULE:FREQ=DAILY;COUNT=3")), ["2027-01-07T10:00"]);
  assert.deepEqual(list("2027-01-01T00:00Z", "2027-03-01T00:00Z", event("UID:e", "DTSTART:20261208T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=2TU")), ["2027-01-12T10:00", "2027-02-09T10:00"]);
  assert.deepEqual(list("2027-01-01T00:00Z", "2027-03-01T00:00Z", event("UID:f", "DTSTART:20261225T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=-1FR")), ["2027-01-29T10:00", "2027-02-26T10:00"]);
  assert.deepEqual(list("2027-01-01T00:00Z", "2028-12-31T00:00Z", event("UID:g", "DTSTART:20200310T100000Z", "RRULE:FREQ=YEARLY")), ["2027-03-10T10:00", "2028-03-10T10:00"]);
  assert.deepEqual(list("2027-03-08T00:00Z", "2027-03-20T00:00Z", event("UID:h", "DTSTART" + NY + "20270308T090000", "RRULE:FREQ=WEEKLY")), ["2027-03-08T14:00", "2027-03-15T13:00"]);
  assert.ok(LedCalendar.valid("https://calendar.google.com/calendar/ical/a%40b.c/private-0/basic.ics"));
  for (const url of ["http://calendar.google.com/calendar/ical/a/b.ics", "https://evil.example/calendar.google.com/calendar/ical/a.ics", "https://calendar.google.com/calendar/u/0/r"]) assert.ok(!LedCalendar.valid(url), url);
  console.log("ok calendar");
}

const LedCrypto = vm.runInThisContext(read("extension/crypto.js") + ";LedCrypto");
const code = LedCrypto.newCode(), a = await LedCrypto.open(code), b = await LedCrypto.open(LedCrypto.newCode());
assert.equal(LedCrypto.clean(" " + code.toLowerCase().match(/.{4}/g).join("-")), code);
assert.equal(LedCrypto.clean("ABC"), null);
assert.match(a.url, /^https:\/\/ntfy\.sh\/[0-9a-f]{40}$/);
assert.notEqual(a.url, b.url);
assert.equal(new Set([a.url, a.agentUrl, a.meetingUrl]).size, 3);
const song = { at: 1, title: "Şarkı 🎵 " + "ü".repeat(110), artist: "x".repeat(60), end: null };
const sealed = await LedCrypto.seal(a.key, song);
assert.ok(sealed.length < 4096 && !atob(sealed).includes("xxx"));
assert.equal(sealed.length, (await LedCrypto.seal(a.key, { at: 1, title: "a", artist: "b", end: null })).length);
assert.deepEqual(await LedCrypto.unseal(a.key, sealed), song);
await assert.rejects(LedCrypto.unseal(b.key, sealed));
console.log("ok crypto");
