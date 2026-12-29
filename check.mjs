// Runs every module in the real worker.js with a fake browser: node check.mjs
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const API = { corquaid: '{"number":3,"people":[{"iss":true},{"iss":true},{"agency":"CMSA"}]}', genelpara: '{"success":true,"data":{"GA":{"satis":"6036","yon":"moneyUp"}}}', wingelope: '{"inFlight":18}' };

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
  return { box, logs, frame: () => frame, blank: "1a1a1aff".repeat(64 * height) };
}

for (const id of readdirSync(new URL("modules/", import.meta.url)).filter((f) => f !== "LICENSE")) {
  const on = run(id, true), off = run(id, false);
  assert.deepEqual(on.logs, [], id);
  assert.notEqual(on.frame(), on.blank, id + " draws nothing");
  assert.notEqual(off.frame(), on.blank, id + " draws nothing offline");
  for (const { id: action } of JSON.parse(read(`modules/${id}/manifest.json`)).actions ?? []) on.box.onmessage({ data: action });
  assert.deepEqual(on.logs, [], id + " actions");
  // Widths measured from the modules' preview.png
  assert.equal(on.box.textWidth("GRAM", 1), 17);
  assert.equal(on.box.textWidth("", 1), 0);
  if (id === "clock") for (let d = 0; d < 7 * 366; d++) {
    const text = on.box.dateText(new Date(2027, 0, 1 + d));
    assert.ok(text && on.box.textWidth(text, 1) <= 64, "date too wide: " + text);
  }
  if (id === "weather") for (const [value, text] of [[-0.4, "0"], [-12.2, "-12"], [21.5, "22"]]) assert.equal(on.box.degrees(value), text);
  console.log("ok", id);
}
