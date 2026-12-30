// A roof terrace in Ankara, full screen. Sun, moon and weather follow the real ones, a robot at the desk shows
// what Claude Code does and dances to the music, and a LED strip carries the numbers.
// Every job Claude Code finishes adds a floor to the city, which starts low again each morning; the balloon flies
// as high as gold stands that day; at night each song colours the sky in its own way.
// Draws single LEDs through LEDS (see worker.js) with colours as numbers; distances are in LEDs.
var W = LEDS.width, H = LEDS.height;
var STRIP = H - 24, FLOOR = STRIP - 8, DESK = FLOOR - 14, MID = Math.floor(W / 2);
var TALL = H > W ? 16 : 0; // room for a higher castle and tower when upright

// ---- Data ----
var data = { weather: null, gold: null, rates: null, crypto: null, quake: null };
var news = { meeting: null, agent: null, music: null, off: [], built: null };
var tries = {}, poked = 0;

var launched = 0;
var grownAt = 0; // when the latest floor came

function receive(message) {
  if (news.built !== null && message.built > news.built) grownAt = Date.now();
  news = message;
}
function handleAction(id) {
  if (id === "poke") poked = Date.now();
  if (id === "launch") launched = Date.now();
}

var SOURCES = [
  { key: "weather", every: 600000, url: function (c) {
    return "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(c.lat) + "&longitude=" + encodeURIComponent(c.lon)
      + "&current=temperature_2m,weather_code&daily=sunrise,sunset&timeformat=unixtime&timezone=auto&forecast_days=1";
  }, read: function (a) {
    return { now: a.current.temperature_2m, code: a.current.weather_code, rise: a.daily.sunrise[0] * 1000, set: a.daily.sunset[0] * 1000 };
  } },
  { key: "gold", module: "tr-gold-price", every: 600000, url: function () { return "https://api.genelpara.com/json/?list=altin"; }, read: function (a) { return a.data.GA; } },
  { key: "rates", module: "currency", every: 600000, url: function () { return "https://api.genelpara.com/json/?list=doviz&sembol=USD,EUR"; }, read: function (a) { return a.data; } },
  { key: "crypto", module: "crypto", every: 600000, url: function () {
    return "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,pax-gold&vs_currencies=usd,eur,try&include_24hr_change=true";
  }, read: function (a) { return a; } },
  { key: "quake", module: "earthquake", every: 300000, url: function (c) {
    return "https://www.seismicportal.eu/fdsnws/event/1/query?format=json&limit=1&orderby=time&minmag=3&maxradius=5&lat=" + encodeURIComponent(c.lat) + "&lon=" + encodeURIComponent(c.lon);
  }, read: function (a) { var p = a.features[0].properties; return { mag: p.mag, at: Date.parse(p.time) }; } }
];

// One request a frame at most, so that the picture hardly stops.
function load(config) {
  var now = Date.now();
  var due = SOURCES.filter(function (s) { return news.off.indexOf(s.module) < 0 && now - (tries[s.key] || 0) >= (data[s.key] ? s.every : 60000); })[0];
  if (!due) return;
  tries[due.key] = now;
  try {
    var body = httpGet(due.url(config));
    if (body) data[due.key] = due.read(JSON.parse(body));
    if (body && due.key === "crypto") spare(data.crypto);
  } catch (e) {
    log("scene " + due.key + ": " + e);
  }
}

// genelpara.com allows a household 1000 requests a day. When it refuses, a gold-backed coin and what a bitcoin costs
// in each currency stand in.
function spare(coins) {
  var ounce = coins["pax-gold"], coin = coins.bitcoin;
  if (ounce && (!data.gold || data.gold.about))
    data.gold = { satis: ounce["try"] / 31.1035, degisim: ounce.try_24h_change, yon: ounce.try_24h_change >= 0 ? "moneyUp" : "moneyDown", about: true };
  if (coin && coin.eur && (!data.rates || data.rates.about)) data.rates = { about: true, USD: { satis: coin["try"] / coin.usd }, EUR: { satis: coin["try"] / coin.eur } };
}

// ---- Drawing ----
function dot(x, y, c) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  var at = (y * W + x) * 4, p = LEDS.data;
  p[at] = c >> 16;
  p[at + 1] = c >> 8 & 255;
  p[at + 2] = c & 255;
}
function box(x, y, w, h, c) { for (var r = 0; r < h; r++) for (var i = 0; i < w; i++) dot(x + i, y + r, c); }
function veil(x, y, c, a) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  var at = (y * W + x) * 4, p = LEDS.data;
  p[at] += ((c >> 16) - p[at]) * a;
  p[at + 1] += ((c >> 8 & 255) - p[at + 1]) * a;
  p[at + 2] += ((c & 255) - p[at + 2]) * a;
}
function mix(a, b, t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var red = a >> 16, green = a >> 8 & 255, blue = a & 255;
  return red + ((b >> 16) - red) * t << 16 | green + ((b >> 8 & 255) - green) * t << 8 | blue + ((b & 255) - blue) * t;
}
function disc(cx, cy, r, paint) {
  for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) paint(cx + x, cy + y, x, y);
}
function sprite(rows, x, y, colors) {
  rows.forEach(function (row, r) { for (var i = 0; i < row.length; i++) if (colors[row[i]] !== undefined) dot(x + i, y + r, colors[row[i]]); });
}
// The same "random" number for the same n every time.
function chance(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

// ---- Sky ----
var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// day: 0 at night to 1 by day; glow: 1 at sunrise and sunset.
function light(now, weather) {
  var minutes = Math.min(now - weather.rise, weather.set - now) / 60000;
  return { day: Math.max(0, Math.min(1, (minutes + 35) / 70)), glow: Math.max(0, 1 - Math.abs(minutes) / 55) };
}
function kind(code) {
  if (code <= 1) return { clouds: code, cover: 0 };
  if (code === 2) return { clouds: 4, cover: 0.2 };
  if (code === 3) return { clouds: 8, cover: 0.6 };
  if (code <= 48) return { clouds: 4, cover: 0.7, fog: true };
  if (code >= 95) return { clouds: 9, cover: 0.9, rain: 70, storm: true };
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return { clouds: 8, cover: 0.7, snow: 70 };
  return { clouds: 8, cover: 0.8, rain: code <= 57 ? 25 : code === 65 || code === 82 ? 90 : 55 };
}

// The sky changes slowly, so its picture is kept for ten seconds.
var kept = { key: "", picture: null };
function sky(s) {
  var top = mix(mix(0x060a1c, 0x2f7fd0, s.day), 0x382050, s.glow * 0.85);
  var low = mix(mix(0x503478, 0x9de1ef, s.day), 0xff9658, s.glow * 0.9);
  var grey = mix(0x10141f, 0x8796a6, s.day);
  top = mix(top, mix(grey, 0x000000, 0.25), s.cover);
  low = mix(low, grey, s.cover * 0.8);
  if (s.flash) { top = mix(top, 0xffffff, 0.5); low = mix(low, 0xffffff, 0.5); }
  s.low = low;
  var key = [Math.floor(s.ms / 10000), s.cover, Boolean(s.flash)].join();
  if (key === kept.key) return LEDS.data.set(kept.picture);
  var steps = 14, colors = [];
  for (var i = 0; i <= steps; i++) colors.push(mix(top, low, i / steps));
  for (var y = 0; y < FLOOR; y++) for (var x = 0; x < W; x++) dot(x, y, colors[Math.min(steps, Math.floor(y / FLOOR * steps + BAYER[(y & 3) * 4 + (x & 3)] / 16))]);
  kept = { key: key, picture: LEDS.data.slice() };
}

function stars(s) {
  var strength = (1 - s.day * 2) * (1 - s.cover);
  if (strength <= 0) return;
  for (var i = 0; i < W * 0.45; i++) {
    var twinkle = 0.55 + 0.45 * Math.sin(s.ms / 700 + i * 2.4);
    veil(chance(i) * W, chance(i + 500) * (FLOOR - 45), 0xffffff, strength * twinkle * (0.35 + chance(i + 900) * 0.65));
  }
}

function heavens(s, now, weather) {
  function path(f) { return { x: Math.round(W * (0.08 + 0.84 * f)), y: Math.round(FLOOR - 26 - Math.sin(Math.PI * f) * (FLOOR - 44)) }; }
  var seen = 1 - s.cover, f = (now - weather.rise) / (weather.set - weather.rise), at;
  if (f > -0.05 && f < 1.05) {
    at = path(f);
    var color = mix(0xfff1b0, 0xff9a4d, s.glow);
    disc(at.x, at.y, 15, function (x, y, dx, dy) { veil(x, y, color, seen * 0.35 * (1 - Math.sqrt(dx * dx + dy * dy) / 16)); });
    disc(at.x, at.y, 8, function (x, y) { veil(x, y, color, Math.max(0.15, seen)); });
    return;
  }
  var night = 86400000 - (weather.set - weather.rise);
  at = path(((now > weather.set ? now - weather.set : now + 86400000 - weather.set) / night));
  var phase = moon(now), edge = Math.cos(2 * Math.PI * phase);
  disc(at.x, at.y, 7, function (x, y, dx, dy) {
    var limb = Math.sqrt(Math.max(0, 1 - dy * dy / 56)) * 7.5;
    var lit = phase < 0.5 ? dx > edge * limb : dx < -edge * limb;
    veil(x, y, lit ? 0xf4f0dc : 0x2a3354, Math.max(0.12, seen) * (lit ? 1 : 0.6));
  });
}
// 0 new, 0.5 full, counted from the new moon of 6 January 2000.
function moon(now) { var age = (now - 947182440000) / 86400000 / 29.530588853; return age - Math.floor(age); }

// Now and then something crosses the sky: birds by day, a plane or a shooting star at night.
function passing(s) {
  var t = s.ms % 45000 / 45000, round = Math.floor(s.ms / 45000), x, y;
  if (s.day > 0.4 && !s.rain && !s.snow) {
    if (t > 0.45) return;
    x = -20 + (W + 60) * t / 0.45;
    y = 62 + 14 * chance(round);
    [[0, 0], [-7, 4], [-8, -4], [-15, 7], [-16, -7]].forEach(function (at, i) {
      var up = Math.floor(s.ms / 180 + i) % 2, bx = x + at[0], by = y + at[1] + Math.sin(s.ms / 600 + i);
      dot(bx, by, 0x1f2937);
      [1, 2].forEach(function (w) { [-w, w].forEach(function (side) { dot(bx + side, by + (up ? -w : w === 1 ? 0 : 1), 0x1f2937); }); });
    });
  } else if (s.day < 0.3 && s.cover < 0.5) {
    if (t < 0.6) {
      x = W + 10 - (W + 30) * t / 0.6;
      y = 58 + 12 * chance(round) - t * 8;
      box(x, y, 5, 1, 0x64748b);
      dot(x + 5, y - 1, 0x64748b);
      if (Math.floor(s.ms / 400) % 2) dot(x + 2, y + 1, 0xff4d4d);
      else dot(x, y, 0xffffff);
    } else if (t > 0.8 && t < 0.815) {
      var k = (t - 0.8) / 0.015;
      x = W * (0.25 + chance(round) * 0.5) + k * 40;
      for (var i = 0; i < 14; i++) veil(x - i, 8 + k * 22 - i * 0.55, 0xffffff, 1 - i / 14);
    }
  }
}

function clouds(s) {
  var color = mix(mix(0x2a3047, 0xffffff, s.day), 0xffb08a, s.glow * 0.5), dark = mix(color, 0x5b6577, 0.35 + s.cover * 0.3);
  color = mix(color, 0x9aa6b5, s.cover * 0.5 * s.day);
  for (var i = 0; i < s.clouds; i++) {
    var span = W + 60, x = (chance(i + 40) * span + s.ms / (260 + chance(i) * 260)) % span - 40, y = 10 + chance(i + 70) * (FLOOR - 80);
    var size = 5 + Math.floor(chance(i + 90) * 4);
    [[0, 0, 0], [size, -size / 2, 1], [size * 2.1, 0, 0], [size * 1.1, 1, 0]].forEach(function (part) {
      disc(Math.round(x + part[0]), Math.round(y + part[1]), size - 1 + part[2], function (px, py) { if (py <= y + size * 0.6) veil(px, py, py > y + size * 0.25 ? dark : color, 0.85); });
    });
  }
}

// ---- City ----
function ridge(x, seed, height) { return height * (0.55 + 0.25 * Math.sin(x / 31 + seed) + 0.2 * Math.sin(x / 13 + seed * 3)); }

function hills(s) {
  var far = mix(s.low, mix(0x0c1226, 0x54708c, s.day), 0.6), near = mix(s.low, mix(0x090e1e, 0x3f5a63, s.day), 0.8);
  for (var x = 0; x < W; x++) {
    var h = Math.round(ridge(x, 1, 44));
    box(x, FLOOR - h, 1, h, far);
  }
  castle(Math.floor(W * 0.15), s, near);
  for (x = 0; x < W; x++) {
    h = Math.round(ridge(x, 4.2, 22));
    box(x, FLOOR - h, 1, h, near);
  }
  tower(Math.floor(W * 0.84), s);
}

function castle(x, s) {
  var stone = mix(s.low, mix(0x3b3346, 0xc79a6c, s.day), 0.85), shade = mix(stone, 0x000000, 0.25), y = FLOOR - 50 - TALL;
  for (var i = -34; i <= 34; i++) box(x + i, y + 9 + i * i / 50, 1, 55, mix(s.low, mix(0x232c48, 0x6b7a58, s.day), 0.7));
  [[-19, 3, 7, 12], [-12, 5, 9, 9], [-3, 0, 8, 14], [5, 5, 9, 9], [14, 3, 7, 12]].forEach(function (part) {
    box(x + part[0], y + part[1], part[2], part[3], part[1] === 5 ? shade : stone);
    for (var i = 0; i < part[2]; i += 2) dot(x + part[0] + i, y + part[1] - 1, part[1] === 5 ? shade : stone);
  });
  if (s.day < 0.5) [-16, 1, 17].forEach(function (i) { box(x + i, y + 8, 1, 2, 0xffc46b); });
  // The flag
  box(x + 1, y - 9, 1, 8, 0x9aa3b2);
  for (i = 0; i < 6; i++) box(x + 2 + i, y - 9 + Math.round(Math.sin(s.ms / 220 + i) * 0.6), 1, 4, 0xd8202f);
}

function tower(x, s) {
  var wall = mix(mix(0x39415e, 0xe6e9ee, s.day), s.low, 0.15), shade = mix(wall, 0x000000, 0.25), y = FLOOR - 58 - TALL;
  box(x - 2, y + 14, 5, 44 + TALL, wall);
  box(x + 1, y + 14, 2, 44 + TALL, shade);
  [[-4, 6, 9], [-7, 7, 15], [-8, 8, 17], [-8, 9, 17], [-8, 10, 17], [-6, 11, 13], [-4, 12, 9], [-3, 13, 7]].forEach(function (row) { box(x + row[0], y + row[1], row[2], 1, row[1] > 10 ? shade : wall); });
  for (var i = -7; i <= 7; i += 2) dot(x + i, y + 9, s.day < 0.5 ? 0xffd27a : 0x4e6a86);
  box(x, y - 2, 1, 8, shade);
  if (s.day < 0.5) {
    var band = s.music ? hue(s.ms / 16) : 0xff5374;
    box(x - 7, y + 11, 15, 1, band);
    box(x - 5, y + 6, 11, 1, band);
    for (var j = 0; j < 12; j++) veil(x, y + 15 + j, band, 0.7 - j / 18);
  }
  if (s.day < 0.5 && Math.floor(s.ms / 1000) % 2) dot(x, y - 3, 0xff3b30);
}

// The plots are always the same. Without a Mac the houses have a fixed height, else two floors and one more per job.
var PLOTS = [];
for (var plotX = -4, plot = 0; plotX < W; plot++) {
  var plotW = 13 + Math.floor(chance(plot + 11) * 10);
  PLOTS.push({ x: plotX, w: plotW, h: 18 + Math.floor(chance(plot + 23) * 22) });
  plotX += plotW + (chance(plot + 31) > 0.6 ? 2 : 0);
}
// Which plot gets the next floor, for every job until the city is full: round after round over all plots, each round
// in another order. Each house has a height of its own that it stops at.
var SITES = [];
for (var round = 0; round < 7; round++) {
  PLOTS.map(function (_, i) { return i; })
    .sort(function (a, b) { return chance(a + round * 50) - chance(b + round * 50); })
    .forEach(function (i) { if (round < 2 + Math.floor(chance(i + 61) * 6)) SITES.push(i); });
}
function floors(built) {
  var list = PLOTS.map(function () { return 2; });
  SITES.slice(0, built).forEach(function (i) { list[i]++; });
  return list;
}

// The crane stands on the house that grew last and lets a new floor down.
function crane(s, built) {
  if (!built || built > SITES.length) return;
  var last = SITES[built - 1], p = PLOTS[last], roof = FLOOR - floors(built)[last] * 6 - 3, x = p.x + Math.floor(p.w / 2), steel = mix(0x6b4a10, 0xf5b820, 0.35 + s.day * 0.65);
  for (var y = roof - 15; y < roof; y++) { dot(x, y, steel); dot(x + 2, y, steel); if (y % 3 === 0) dot(x + 1, y, steel); }
  box(x - 5, roof - 16, 20, 1, steel);
  box(x - 5, roof - 15, 3, 3, 0x59606e);
  var since = Date.now() - grownAt, fresh = since < 5000, swing = fresh ? 0 : Math.round(Math.sin(s.ms / 1100) * 2);
  var rope = fresh ? 3 + since / 5000 * 10 : 5;
  box(x + 11 + swing, roof - 15, 1, rope, 0xcbd5e1);
  box(x + (fresh ? 7 : 10) + swing, roof - 15 + rope, fresh ? 9 : 3, fresh ? 4 : 2, fresh ? 0xffc766 : steel);
  if (s.day < 0.5 && Math.floor(s.ms / 800) % 2) dot(x + 1, roof - 17, 0xff3b30);
}

function houses(s, hour, built) {
  // How many windows are lit: most in the evening, few late at night.
  var awake = s.day > 0.6 ? 0.04 : hour >= 17 && hour < 23 ? 0.6 : hour === 23 || hour === 6 || hour === 7 ? 0.3 : 0.1;
  var paints = [0xc98f6b, 0xb7a58e, 0x9fb0b8, 0xd2b48c, 0xa8745c], high = built === null ? null : floors(built);
  PLOTS.forEach(function (p, n) {
    var x = p.x, w = p.w, y = FLOOR - (high ? high[n] * 6 + 3 : p.h);
    var wall = mix(mix(0x171c30, paints[n % paints.length], s.day * 0.85), s.low, 0.12);
    box(x, y, w, FLOOR - y, wall);
    box(x + w - 2, y, 2, FLOOR - y, mix(wall, 0x000000, 0.25));
    box(x, y - 1, w, 1, s.snow ? 0xf2f6fb : mix(wall, 0x000000, 0.35));
    if (s.snow) box(x, y - 2, w - 1, 1, 0xf2f6fb);
    else if (chance(n + 5) > 0.5) { box(x + 4, y - 5, 4, 4, mix(wall, 0x000000, 0.2)); box(x + w - 6, y - 7, 1, 6, 0x59606e); }
    for (var wy = y + 3, r = 0; wy < FLOOR - 4; wy += 6, r++) for (var wx = x + 2, c = 0; wx < x + w - 4; wx += 5, c++) {
      var id = n * 97 + r * 13 + c, lit = chance(id + Math.floor((s.ms / 60000 + id) / 9)) < awake;
      if (s.music && s.day < 0.5) {
        var level = 0.5 + 0.35 * Math.sin(n * 2 + s.ms / 490) + 0.15 * Math.sin(c + s.ms / 180);
        if ((FLOOR - wy - 3) / (FLOOR - y) < level) {
          box(wx, wy, 3, 3, hue(n * 19 + r * 12 + s.ms / 45));
          continue;
        }
      }
      box(wx, wy, 3, 3, lit ? (chance(id) > 0.25 ? 0xffc766 : 0x9fd0ff) : mix(wall, 0x0a1020, 0.55));
    }
  });
}

// The next meeting comes by cable car: it sets out half an hour before and reaches the robot when the meeting starts.
function cableCar(s, left) {
  var way = Math.max(0, Math.min(1, left / 1800000)), end = { x: MID + 25, y: DESK - 33 }, start = { x: W + 8, y: FLOOR - 60 };
  function rope(x) { var t = (x - end.x) / (start.x - end.x); return end.y + (start.y - end.y) * t + 5 * Math.sin(Math.PI * t); }
  for (var line = end.x; line < W; line++) dot(line, rope(line), mix(0x20242f, 0x55606f, s.day));
  box(end.x - 1, end.y - 2, 2, FLOOR - end.y + 2, 0x4b5563);
  var x = Math.round(end.x + (start.x - end.x) * way), y = Math.round(rope(x)), sway = left > 0 ? Math.round(Math.sin(s.ms / 900) * 0.7) : 0;
  box(x, y, 1, 4, 0x9aa3b2);
  box(x - 6 + sway, y + 4, 13, 11, 0xdc2626);
  box(x - 5 + sway, y + 3, 11, 1, 0xf8fafc);
  box(x - 5 + sway, y + 6, 11, 5, s.day < 0.5 ? 0xffe08a : 0xbfe3f7);
  // Somebody is in it and waves on arrival
  box(x - 2 + sway, y + 7, 5, 4, 0x60a5fa);
  dot(x - 1 + sway, y + 8, 0x0f172a);
  dot(x + 1 + sway, y + 8, 0x0f172a);
  if (left <= 0 && Math.floor(s.ms / 300) % 2) box(x + 4 + sway, y + 5, 1, 3, 0x60a5fa);
}

// A balloon for gold: in the middle when the price stands still, above the roofs when it rises, behind them when it falls.
function balloon(s, gold) {
  var percent = Math.max(-1.5, Math.min(1.5, parseFloat(gold.degisim) || 0)), x = Math.round(W * 0.69 + Math.sin(s.ms / 9000) * 5);
  var y = Math.round(FLOOR - 42 - percent * 13 + Math.sin(s.ms / 1700)), dim = 0.65 + 0.35 * s.day, glow = s.day < 0.5 && Math.floor(s.ms / 700) % 5 < 2;
  disc(x, y, 8, function (px, py, dx, dy) {
    var c = Math.abs(dx) < 2 ? 0xfff0a8 : Math.abs(dx) < 5 ? 0xfacc15 : 0xd99a06;
    dot(px, py, mix(0x2a2010, c, glow ? 1 : dy > 5 ? dim * 0.8 : dim));
  });
  box(x - 4, y + 9, 9, 1, mix(0x2a2010, 0xb45309, dim));
  [-3, 3].forEach(function (side) { for (var i = 0; i < 4; i++) dot(x + side - Math.sign(side) * (i > 1 ? 1 : 0), y + 10 + i, 0x7c5a32); });
  box(x - 2, y + 14, 5, 3, mix(0x20140a, 0x9a6236, dim));
}

// Northern lights in two colours that belong to the song.
function aurora(s, song) {
  var hash = 0, name = song.title + song.artist, strength = (1 - s.day * 2.5) * (1 - s.cover * 0.7);
  if (strength <= 0) return;
  for (var i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 3600;
  var one = hue(hash / 10), two = hue(hash / 10 + 70);
  for (var x = 0; x < W; x++) {
    var foot = 46 + Math.sin(x / 27 + s.ms / 2600) * 9 + Math.sin(x / 11 - s.ms / 1900) * 4, tall = 26 + 12 * Math.sin(x / 17 + s.ms / 1300);
    var ray = 0.45 + 0.4 * Math.sin(x / 3.1 + s.ms / 700) * Math.sin(x / 19 - s.ms / 3100);
    for (var y = Math.max(0, Math.floor(foot - tall)); y < foot; y++) {
      var up = (foot - y) / tall;
      veil(x, y, mix(one, two, up), strength * ray * (1 - up) * Math.min(1, (foot - y) / 4) * 0.85);
    }
  }
}
function hue(degrees) {
  function part(n) { var k = (n + degrees / 30) % 12; return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }
  return part(0) << 16 | part(8) << 8 | part(4);
}

function fireworks(s) {
  for (var i = 0; i < 5; i++) {
    var clock = s.ms / 1900 + i * 0.37, t = clock % 1, id = Math.floor(clock) * 7 + i * 31, x = W * (0.12 + 0.76 * chance(id)), y = 14 + chance(id + 3) * 44, color = hue(chance(id + 5) * 360);
    if (t < 0.25) { veil(x, FLOOR - (FLOOR - y) * t * 4, 0xffe9b0, 0.9); continue; }
    var spread = Math.sqrt((t - 0.25) / 0.75) * 20;
    for (var k = 0; k < 22; k++) {
      var angle = k / 22 * Math.PI * 2, reach = spread * (k % 2 ? 1 : 0.6);
      var fx = x + Math.cos(angle) * reach, fy = y + Math.sin(angle) * reach + t * t * 7, shine = Math.min(1, 1.6 - t * 1.6);
      veil(fx, fy, k % 3 ? color : 0xffffff, shine);
      veil(fx + 1, fy, color, shine);
      veil(fx, fy + 1, color, shine * 0.7);
      veil(x + Math.cos(angle) * reach * 0.8, y + Math.sin(angle) * reach * 0.8 + t * t * 6, color, (1 - t) * 0.5);
    }
  }
}
// The first ten minutes of the year, and a moment for every tenth job of the day.
function party(date, built) {
  return date.getMonth() === 0 && date.getDate() === 1 && date.getHours() === 0 && date.getMinutes() < 10
    || built > 0 && built % 10 === 0 && Date.now() - grownAt < 12000;
}

function falling(s) {
  var i, x, y;
  for (i = 0; i < (s.rain || 0); i++) {
    x = (chance(i) * (W + 30) + s.ms * 0.03) % (W + 30) - 15;
    y = (chance(i + 300) * FLOOR + s.ms * (0.16 + chance(i) * 0.06)) % FLOOR;
    if (Math.abs(x - MID) < 31 && y > DESK - 46) continue; // dry under the umbrella
    for (var k = 0; k < 4; k++) veil(x + k * 0.35, y + k, 0xa9cdf2, 0.6);
    if (i % 3 === 0) veil(chance(i + Math.floor(s.ms / 250)) * W, FLOOR + 1 + i % 5, 0xcfe6ff, 0.6);
  }
  for (i = 0; i < (s.snow || 0); i++) {
    x = (chance(i) * W + Math.sin(s.ms / 900 + i) * 5 + W) % W;
    y = (chance(i + 300) * FLOOR + s.ms * (0.012 + chance(i) * 0.012)) % FLOOR;
    dot(x, y, 0xffffff);
    if (i % 4 === 0) dot(x + 1, y, 0xffffff);
  }
  var mist = mix(0x39415a, 0xdfe6ec, s.day);
  if (s.fog) for (y = FLOOR - 58; y < FLOOR; y++) for (x = 0; x < W; x++) veil(x, y, mist, Math.min(1, (y - FLOOR + 58) / 22) * (0.42 + 0.22 * Math.sin(x / 23 + y / 7 + s.ms / 4000)));
}

// ---- Terrace ----
var CAT = ["..k......", ".kkk....k", ".kkkkkk.k", "kkkkkkkkk", ".kkkkkkk."];

// The second desk belongs to a little courier. It reacts to the same news,
// never claiming that another agent is connected.
function courier(s, doing, age) {
  var ms = s.ms, beat = Math.floor(ms / 250) % 4, dance = doing.name === "dance";
  var asleep = doing.name === "sleep" && age > 5000, cheer = doing.name === "cheer";
  var signal = age < 5000 || cheer, looking = signal || s.ask;
  var x = MID + 47, y = DESK - 24 + Math.round(Math.sin(ms / 550) * 1.5);
  if (dance) { x += [-3, 0, 3, 0][beat]; y -= [0, 3, 5, 3][beat]; }
  if (asleep) y = DESK - 18;
  if (doing.name === "cat" || doing.name === "stars") { x += 11; y -= 10; }
  var dark = 0x121e39, shell = 0xe4efff, shade = 0x8caccf, teal = 0x4cf7d6;
  var led = s.ask ? 0xffc252 : dance ? hue(ms / 9) : teal;
  // Magnetic feet, porcelain shell, a dark wraparound visor.
  box(x - 6, y + 13, 13, 9, shade);
  box(x - 5, y + 14, 11, 6, shell);
  box(x - 2, y + 16, 5, 2, led);
  for (var side = -1; side <= 1; side += 2) {
    var lift = signal || dance && (beat < 2) === (side === 1);
    box(x + side * 8 - 1, y + (lift ? 9 : 15), 3, 6, shade);
    box(x + side * 10 - 2, y + (lift ? 7 : 19), 5, 4, shell);
    box(x + side * 4 - 2, y + 22, 5, 2, teal);
  }
  box(x - 8, y, 17, 15, shade);
  box(x - 10, y + 2, 21, 11, shell);
  box(x - 7, y, 15, 3, 0xffffff);
  box(x - 8, y + 4, 17, 8, dark);
  box(x - 7, y + 3, 15, 10, dark);
  for (side = -1; side <= 1; side += 2) {
    box(x + side * 11 - 1, y + 5, 3, 6, shade);
    box(x + side * 12, y + 6, 1, 4, led);
    var ex = x + side * 4 - 1 - (looking ? 1 : 0);
    if (asleep || ms % 5000 < 150) box(ex, y + 9, 3, 1, teal);
    else if (dance || signal) sprite([".t.", "t.t"], ex, y + 6, { t: led });
    else box(ex, y + 6, 3, 4, led);
  }
  box(x + 5, y - 4, 1, 5, shade);
  box(x + 4, y - 6, 3, 3, led);
  var base = MID + 47;
  box(base - 13, DESK, 27, 4, 0x222e4c);
  box(base - 13, DESK, 27, 1, teal);
  box(base + 9, DESK + 4, 3, 10, 0x253551);
  if (!asleep && doing.name !== "cat") {
    box(base - 9, DESK - 8, 19, 8, 0x42567d);
    box(base - 9, DESK - 8, 19, 1, 0xb6d7ed);
    if (dance) for (var i = 0; i < 5; i++) {
      var h = 1 + Math.floor(chance(i + beat) * 5);
      box(base - 6 + i * 3, DESK - h - 1, 2, h, hue(beat * 50 + i * 30));
    }
    else sprite(["t.....", ".t....", "..t...", ".t.ttt", "t....."], base - 3, DESK - 6, {t: teal});
  }
}

// A tap or a new floor sends a letter across the roof. Keep questions unobstructed.
function delivery(ms, age) {
  var t = age / 4800;
  if (t < 0 || t >= 1) return;
  var x = MID + 43 - 26 * Math.min(1, t * 1.6), y = DESK - 32 - 4 * Math.sin(t * Math.PI);
  if (t < 0.63) {
    var wing = Math.floor(ms / 125) % 2;
    sprite(["..www......", ".wkwwo.....", "owwwww...ww", "..wwwwwwww.", "...bbbbbb.."], x - 6, y - 6, {w:0xffffff,k:0x182035,o:0xffad49,b:0x91b6e4});
    sprite(wing ? ["...ww", "..www", ".wwww", "wwww."] : ["wwww.", ".www.", "..ww."], x - 1, y - (wing ? 9 : 4), {w:0xc0deff});
    sprite(["ggggggggg","gwwwwwwwg","gwgwwwgwg","gwwgrgwwg","gwwwwwwwg","ggggggggg"], x - 5, y, {g:0xcf7e33,w:0xffefba,r:0xf03d58});
  } else {
    sprite([".rr.rr.","rwrrrrr","rrrrrrr",".rrrrr.","..rrr..","...r..."], x - 3, y - 25 * (t - 0.63), {r:0xff426c,w:0xffdce3});
    for (var i = 0; i < 9; i++) {
      var radius = (t - 0.63) * 55;
      dot(x + radius * Math.cos(i * 2.4), y + radius * Math.sin(i * 2.4), 0xffdc79);
    }
  }
}

// A blue city bus on the boulevard below the terrace.
function boulevard(s) {
  var y = FLOOR - 3, x = Math.floor(s.ms / 85) % (W + 90) - 35;
  box(0, y, W, 3, 0x202637);
  for (var i = 0; i < W; i += 12) box(i, y + 1, 5, 1, 0x93846f);
  box(x, y - 9, 29, 9, 0x197bc4);
  box(x + 1, y - 10, 26, 1, s.snow ? 0xffffff : 0xabc7dc);
  box(x, y - 4, 29, 1, 0xf8f8fa);
  for (i = 1; i < 29; i += 4) box(x + i, y - 8, 3, 4, s.day < 0.5 ? 0xffd388 : 0x1f364f);
  box(x + 4, y - 1, 4, 3, 0x0c101e);
  box(x + 21, y - 1, 4, 3, 0x0c101e);
  box(x + 27, y - 3, 2, 2, 0xffee88);
  dot(x, y - 2, 0xff4355);
  if (s.day < 0.5) for (i = 0; i < 14; i++) veil(x + 29 + i, y, 0xffe79c, (14 - i) / 22);
}

// The cat takes a short flight and lands back on the terrace.
function spaceCat(age, fur) {
  var t = age / 7800, lift = Math.min(1, t * 5, (1 - t) * 5);
  var flight = Math.max(0, Math.min(1, (t - 0.2) / 0.6));
  var x = MID + 47 - Math.round(104 * Math.pow(Math.sin(flight * Math.PI), 2));
  var y = FLOOR - Math.round((FLOOR - (H >= 150 ? 70 : 42)) * lift) + Math.round(Math.sin(t * 32) * lift);
  var cyan = 0x5bfff0;
  for (var k = 0; k < 10; k++) {
    var line = 2 + (Math.floor(age / 85) + k * 3) % 13;
    veil(x - 5 + k, y + line, cyan, (15 - line) * 0.05);
  }
  disc(x, y - 4, 7, function (a, b) { veil(a, b, 0x63d9ff, 0.42); });
  sprite(["g.....g","ggggggg","ggygygg","ggggggg",".ggggg."], x - 3, y - 8, {g:fur,y:0x192238});
  box(x - 8, y - 3, 17, 4, 0x4d618e);
  box(x - 11, y - 2, 23, 2, 0xc5dfff);
  for (k = -2; k <= 2; k++) box(x + k * 4 - 1, y - 2, 2, 2, (Math.floor(age / 150) + k + 3) % 3 ? cyan : 0xff698c);
}

function terrace(s, mood, ms) {
  var floor = s.snow ? 0xe6edf5 : mix(0x2b2430, 0x9a6a4a, 0.25 + s.day * 0.75), gap = mix(floor, 0x000000, 0.25), night = 1 - s.day;
  for (var x = 0; x < W; x++) for (var y = FLOOR; y < STRIP; y++) dot(x, y, y === FLOOR ? mix(floor, 0xffffff, 0.15) : (x + (y > FLOOR + 4 ? 9 : 0)) % 18 === 0 || y === FLOOR + 4 ? gap : floor);

  // Lights on a string, on after dark
  for (x = MID - 72; x <= MID + 72; x++) {
    var hang = FLOOR - 45 + Math.round(9 * (1 - Math.pow(((x - MID + 72) % 48 - 24) / 24, 2)));
    dot(x, hang, 0x20242f);
    if ((x - MID + 72) % 8 === 4) {
      var bulb = [0xffd27a, 0xff8f6b, 0x8fd3ff][((x - MID + 72) >> 3) % 3];
      box(x, hang + 1, 2, 2, mix(mix(bulb, 0x5b6070, 0.6), bulb, night));
      if (night > 0.5) disc(x, hang + 2, 4, function (px, py) { veil(px, py, bulb, 0.14); });
    }
  }
  box(MID - 73, FLOOR - 46, 2, 46, 0x2b2f3a);
  box(MID + 72, FLOOR - 46, 2, 46, 0x2b2f3a);

  plant(MID - 52, s, ms);
  if (s.rain || s.snow) umbrella(s);
  var doing = act(s, mood, ms);
  robot(s, mood, ms, doing);
  desk(s, ms, doing);
  var age = Date.now() - Math.max(poked, grownAt);
  courier(s, doing, age);
  if (mood !== "waiting") delivery(ms, age);
  var breath = Math.floor(ms / (s.music ? 250 : 1200)) % 2; // the cat nods to the music
  var fur = mix(0x7d5230, 0xe39a4a, 0.3 + s.day * 0.7);
  var flight = Date.now() - launched;
  if (flight < 7800 && mood !== "waiting") return spaceCat(flight, fur);
  sprite(CAT, MID + 42, FLOOR - 4 - breath, { k: fur });
  if (breath) box(MID + 43, FLOOR, 7, 1, fur);
  if (Math.floor(ms / 300) % 9 < 2) dot(MID + 50, FLOOR - 5, fur);
}

function plant(x, s, ms) {
  var leaf = mix(0x16402a, 0x3f9a4f, 0.3 + s.day * 0.7), sway = Math.round(Math.sin(ms / 1500));
  [[-6, -16], [-3, -21], [1, -23], [5, -19], [7, -14], [-1, -15], [3, -14]].forEach(function (at) {
    for (var t = 0; t <= 10; t++) dot(x + 2 + at[0] * t / 10, FLOOR - 7 + (at[1] + 7) * t / 10, 0x2c6b3a);
    disc(x + 2 + at[0] + sway, FLOOR + at[1], 2, function (px, py) { dot(px, py, leaf); });
  });
  box(x - 3, FLOOR - 8, 11, 2, 0xc96f4a);
  box(x - 2, FLOOR - 6, 9, 6, 0xa85838);
}

function umbrella(s) {
  // It stands on the desk behind the robot, in rain blue, with ribs, a tip and a scalloped edge.
  box(MID - 19, DESK - 38, 2, 38, 0x9aa3b2);
  box(MID, DESK - 49, 1, 3, 0x9aa3b2);
  for (var y = 0; y < 11; y++) {
    var half = Math.round(Math.sqrt(1 - Math.pow(Math.max(0, 9 - y) / 10, 2)) * 31);
    for (var x = -half; x <= half; x++) {
      var fold = Math.abs(x) % 12; // from rib to rib
      if (y > 8 && Math.abs(fold - 6) < (y - 8) * 2) continue;
      dot(MID + x, DESK - 46 + y, s.snow && y < 2 ? 0xffffff : fold === 0 && y > 1 ? 0x1d4e89 : x < -half * 0.3 ? 0x5aa9e6 : 0x3b82c4);
    }
  }
  if (s.rain) for (var i = 0; i < 7; i++) { // drops bounce off
    var t = (s.ms / 420 + chance(i)) % 1, at = Math.floor(chance(i + Math.floor(s.ms / 420 + chance(i)) * 7) * 50) - 25;
    veil(MID + at + t * (at < 0 ? -3 : 3), DESK - 47 + Math.abs(at) / 5 - Math.sin(t * 3.1) * 4, 0xcfe6ff, 0.8);
  }
}

// What the robot does. Its moods follow the news; within a mood it goes through several things by itself.
var DUTIES = {
  working: ["type", "think", "type", "read", "type", "build"],
  day: ["look", "coffee", "water", "look", "cat"],
  evening: ["look", "coffee", "stars", "look", "cat"]
};
function act(s, mood, ms) {
  if (s.left !== null && s.left <= 300000 && mood !== "waiting") return { name: "hurry", t: 0 };
  if (mood === "waiting") return { name: s.ask || "permission", t: 0 };
  if (s.music) return { name: "dance", move: Math.floor(ms / 4000) % 5, t: 0 };
  if (mood === "sleeping") return { name: "sleep", t: 0 };
  if (mood === "done") return { name: s.fresh ? "cheer" : "coffee", t: ms % 16000 / 16000 };
  var list = DUTIES[mood === "working" ? "working" : s.day > 0.4 ? "day" : "evening"], span = 16000;
  return { name: list[Math.floor(ms / span) % list.length], t: ms % span / span };
}

function robot(s, mood, ms, doing) {
  var name = doing.name, beat = Math.floor(ms / 250) % 4, dance = name === "dance" ? doing.move : -1, wave = Math.floor(ms / 220) % 2;
  var x = MID - 12, y = DESK - 27 + (name === "sleep" ? 3 : dance >= 0 ? 0 : Math.floor(ms / 900) % 2), left = "down", right = "down", turned = 0, step = 0;

  // Away from the desk and back
  if (name === "water" || name === "cat") {
    var way = Math.min(1, doing.t / 0.2, (1 - doing.t) / 0.2);
    x += Math.round((name === "water" ? -26 : 30) * way);
    if (way < 1) step = 1 + beat % 2;
    else if (name === "water") left = "out";
    else right = "out";
  }
  var there = (name === "water" || name === "cat") && !step;

  if (dance === 0) { x += [-2, 0, 2, 0][beat]; y += beat % 2 * 2; left = beat < 2 ? "up" : "down"; right = beat < 2 ? "down" : "up"; }
  if (dance === 1) { left = beat < 2 ? "out" : "up"; right = beat < 2 ? "up" : "out"; y += beat % 2; }
  if (dance === 2) { y -= [0, 4, 6, 3][beat]; left = right = beat ? "up" : "down"; }
  if (dance === 3) { turned = beat; left = right = beat % 2 ? "down" : "out"; }
  if (dance === 4) { x += Math.round(Math.sin(ms / 500) * 9); left = right = "out"; step = 1 + beat % 2; }
  if (name === "cheer") { left = right = "up"; y -= [0, 2, 3, 1][beat]; }
  if (name === "question") { right = wave ? "wave" : "up"; x += Math.floor(ms / 1500) % 2; }
  if (name === "permission") right = "up";
  if (name === "plan") left = right = "out";
  if (name === "think" || name === "hurry") right = "chin";
  if (name === "hurry") step = Math.floor(ms / 400) % 4 === 0 ? 1 : 0;
  if (name === "coffee") right = doing.t % 0.25 < 0.12 ? "chin" : "down";
  if (name === "build") right = wave ? "up" : "out";
  if (Date.now() - poked < 1200) y -= Math.round(8 * Math.sin((Date.now() - poked) / 1200 * Math.PI));

  var dim = 1 - s.day, shell = mix(0xf08a5d, 0x8a4a48, dim * 0.35), edge = mix(shell, 0x000000, 0.25), eye = 0xf1f5f9;
  var lamp = { working: 0x60a5fa, waiting: 0xffb020, done: 0x4ade80, sleeping: 0x475569, idle: 0xe2e8f0 }[mood];

  // Legs, body and arms
  [[x + 6, step === 1], [x + 14, step === 2]].forEach(function (leg) {
    var foot = FLOOR - (leg[1] || dance === 2 && beat ? 2 : 0);
    box(leg[0], y + 28, 4, foot - y - 28, edge);
    box(leg[0] - 1, foot - 2, 6, 2, shell);
  });
  box(x + 5, y + 17, 14, 12, shell);
  box(x + 10, y + 20, 4, 3, lamp);
  if (s.left !== null) { // dressed for the meeting
    box(x + 9, y + 17, 6, 2, 0xf8fafc);
    box(x + 11, y + 18, 2, 8, 0x1d4ed8);
    box(x + 10, y + 23, 4, 2, 0x1d4ed8);
  }
  var hands = { left: arm(x + 2, -1, left), right: arm(x + 19, 1, right) };
  function arm(ax, side, pose) {
    var ay = y + 18;
    if (pose === "up" || pose === "wave") {
      var reach = pose === "wave" ? 9 : 6;
      box(ax, ay, 3, 3, edge);
      box(ax + side * 3, ay - 3, 3, 5, edge);
      box(ax + side * 6, ay - 9, 3, 7, edge);
      box(ax + side * reach, ay - 15, 3, 7, edge);
      box(ax + side * reach - 1, ay - 19, 5, 5, shell);
      return { x: ax + side * reach + 1, y: ay - 19 };
    }
    if (pose === "out") {
      for (var i = 0; i < 9; i++) box(ax + side * i, ay + 1, 3, 3, edge);
      box(ax + side * 9 - 1, ay, 5, 5, shell);
      return { x: ax + side * 9 + 1, y: ay + 2 };
    }
    if (pose === "chin") return { x: side > 0 ? x + 17 : x + 5, y: y + 13 };
    box(ax, ay, 3, 9, edge);
    return { x: ax + 1, y: ay + 9 };
  }

  // Antenna or a hat: red from 24 December to New Year's Day, yellow for building; head and screen
  if (s.hat) {
    for (var row = 0; row < 9; row++) box(x + 4 + row, y - 1 - row, 16 - row * 1.6, 1, row ? 0xd62839 : 0xf8fafc);
    box(x + 3, y - 2, 18, 2, 0xf8fafc);
    box(x + 13, y - 12, 4, 4, mood !== "waiting" || wave ? lamp : 0xf8fafc);
  } else if (name === "build") {
    box(x + 4, y - 5, 16, 5, 0xfacc15);
    box(x + 7, y - 7, 10, 2, 0xfacc15);
    box(x + 1, y - 1, 22, 2, 0xd9a406);
  } else {
    box(x + 11, y - 5, 2, 5, edge);
    if (mood !== "waiting" || wave) box(x + 10, y - 8, 4, 4, lamp);
  }
  box(x + 1, y, 22, 17, shell);
  box(x, y + 2, 24, 13, shell);
  box(x + 1, y + 16, 22, 1, edge);
  if (turned === 2) for (var v = 0; v < 3; v++) box(x + 7, y + 5 + v * 3, 10, 1, edge); // seen from behind
  else face(x + (turned === 1 ? 5 : turned === 3 ? -5 : 0));
  if (dance >= 0) {
    box(x - 2, y + 4, 3, 9, 0x7ee0a1);
    box(x + 23, y + 4, 3, 9, 0x7ee0a1);
    if (!s.hat) { box(x + 2, y - 2, 20, 2, 0x2f3b52); box(x - 1, y, 3, 5, 0x2f3b52); box(x + 22, y, 3, 5, 0x2f3b52); }
  }

  function face(at) {
    var from = Math.max(x + 1, at + 3), to = Math.min(x + 23, at + 21);
    box(from, y + 3, to - from, 11, 0x141a2b);
    var blink = Math.floor(ms / 160) % 26 === 0, happy = name === "cheer" || dance >= 0 && beat % 2 === 0 || there;
    var gazeX = { think: 1, read: Math.floor(ms / 500) % 3 - 1, water: -1, cat: 1, stars: 1, hurry: 1, question: 0 }[name], gazeY = { think: -1, stars: -1, read: 1, type: 1, hurry: 1 }[name] || 0;
    if (gazeX === undefined) gazeX = name === "look" ? Math.floor(ms / 3000) % 3 - 1 : 0;
    [at + 6, at + 14].forEach(function (ex) {
      if (ex < from || ex + 4 > to) return;
      if (name === "sleep" || blink) return box(ex, y + 8, 4, 1, eye);
      if (happy) return [[0, 1], [1, 0], [2, 0], [3, 1]].forEach(function (p) { box(ex + p[0], y + 6 + p[1], 1, 2, eye); });
      box(ex, y + 5 + (name === "type" || name === "read" ? 2 : 0), 4, 4, eye);
      if (name !== "type" && name !== "read") box(ex + 1 + gazeX, y + 6 + gazeY, 2, 2, 0x141a2b);
    });
    if (name === "question") box(at + 11, y + 11, 2, 1 + wave, eye);
    else if (happy || name === "coffee") box(at + 10, y + 11, 4, 1, eye);
  }

  // Things in hand and in the air
  if (name === "question") bubble(x - 21, y - 13 - wave, function (bx, by) { sprite(["..qqqq..", ".qq..qq.", ".....qq.", "....qq..", "...qq...", "........", "...qq...", "...qq..."], bx + 4, by + 3, { q: 0x2563eb }); });
  if (name === "permission") {
    box(hands.right.x, hands.right.y - 6, 1, 8, 0x8b95a8);
    box(hands.right.x - 7, hands.right.y - 20, 15, 14, 0xffb020);
    box(hands.right.x - 6, hands.right.y - 19, 13, 12, 0xfff7e0);
    box(hands.right.x - 1, hands.right.y - 17, 3, 5, 0xd9480f);
    box(hands.right.x - 1, hands.right.y - 11, 3, 2, 0xd9480f);
  }
  if (name === "plan") {
    box(x - 7, y + 13, 38, 17, 0x1d4ed8);
    box(x - 8, y + 12, 40, 1, 0xe2e8f0);
    [[-4, 16, 10, 1], [-4, 16, 1, 9], [-4, 24, 10, 1], [5, 16, 1, 9], [6, 20, 8, 1], [14, 17, 9, 1], [14, 17, 1, 6], [22, 17, 1, 6], [14, 22, 9, 1]].forEach(function (l) { box(x + l[0] + 2, y + l[1], l[2], l[3], 0xbfdbfe); });
  }
  if (name === "think") {
    box(hands.right.x - 2, hands.right.y + 1, 5, 4, shell);
    bubble(x - 21, y - 11, function (bx, by) { for (var i = 0; i <= Math.floor(ms / 500) % 3; i++) box(bx + 3 + i * 4, by + 5, 2, 2, 0x475569); });
  }
  if (name === "hurry") {
    box(x + 15, y + 14, 6, 6, 0x334155);
    box(x + 16, y + 15, 4, 4, 0xf8fafc);
    dot(x + 17, y + 16, 0x0f172a);
    dot(x + 17 + wave, y + 17, 0xef4444);
    box(x + 20, y + 15, 4, 4, shell);
  }
  if (name === "read") {
    box(x + 3, y + 15, 18, 12, 0xf8fafc);
    for (var line = 0; line < 4; line++) box(x + 5, y + 17 + line * 2, [13, 10, 12, 7][line], 1, line === Math.floor(ms / 1500) % 4 ? 0x2563eb : 0xaab4c3);
  }
  if (name === "build") {
    var hit = !wave;
    box(hands.right.x, hands.right.y - 5, 1, 7, 0xa16207);
    box(hands.right.x - 3, hands.right.y - 8, 7, 4, 0x94a3b8);
    if (hit) for (var spark = 0; spark < 5; spark++) dot(hands.right.x - 4 + chance(spark + Math.floor(ms / 220)) * 12, hands.right.y + 4 - chance(spark + 9) * 8, 0xffe08a);
  }
  if (name === "coffee" && right === "chin") {
    box(x + 13, y + 10, 6, 6, 0xf1f5f9);
    box(x + 18, y + 12, 5, 4, shell);
  }
  if (name === "water" && there) {
    var canX = hands.left.x - 5, canY = hands.left.y - 3;
    box(canX, canY, 7, 6, 0x38bdf8);
    box(canX - 3, canY, 3, 1, 0x0ea5e9);
    for (var drop = 0; drop < 4; drop++) box(canX - 3 - drop % 2, canY + 1 + (ms / 60 + drop * 4) % 13, 1, 2, 0x7dd3fc);
  }
  if (name === "cat" && there) [0, 1].forEach(function (i) {
    var t = (ms / 2400 + i / 2) % 1;
    sprite(["r.r", "rrr", ".r."], Math.round(MID + 43 + i * 4 + Math.sin(t * 6) * 2), Math.round(FLOOR - 9 - t * 16), { r: mix(0xff5d7a, s.low, t * 0.7) });
  });
  if (name === "stars") {
    for (var l = 0; l < 18; l++) box(x + 25 + l * 0.8, y + 9 - l * 0.6, 3, 3, l > 14 ? 0xe2e8f0 : 0x475569);
    for (l = 0; l < 3; l++) for (var d = 0; d < 20; d++) dot(x + 31 + (l - 1) * d * 0.3, y + 8 + d, 0x334155);
  }
  if (name === "cheer") {
    bubble(x - 21, y - 11, function (bx, by) { for (var i = 0; i < 9; i++) box(bx + 3 + i, by + (i < 3 ? 5 + i : 10 - i) - 1, 1, 3, 0x15803d); });
    for (var bit = 0; bit < 24; bit++) dot(MID - 40 + chance(bit) * 80 + Math.sin(ms / 300 + bit) * 2, DESK - 50 + (chance(bit + 40) * 50 + ms / 45) % 50, hue(chance(bit + 80) * 360));
  }
  if (name === "sleep") [0, 1, 2].forEach(function (i) {
    var t = (ms / 2600 + i / 3) % 1;
    sprite(["zzzz", "..z.", ".z..", "zzzz"], Math.round(x + 24 + t * 14), Math.round(y - t * 22), { z: mix(0xffffff, s.low, t) });
  });
}
function bubble(x, y, inside) {
  box(x + 1, y, 13, 13, 0xf8fafc);
  box(x, y + 1, 15, 11, 0xf8fafc);
  box(x + 12, y + 13, 3, 1, 0xf8fafc);
  box(x + 14, y + 14, 2, 1, 0xf8fafc);
  inside(x, y);
}

function desk(s, ms, doing) {
  var wood = mix(0x4a3030, 0xb57a4c, 0.35 + s.day * 0.65), dark = mix(wood, 0x000000, 0.35);
  box(MID - 34, DESK, 68, 3, wood);
  box(MID - 34, DESK + 3, 68, 1, dark);
  box(MID - 31, DESK + 4, 3, 10, dark);
  box(MID + 28, DESK + 4, 3, 10, dark);

  // The laptop, seen from behind; its light flickers while the robot types.
  var busy = doing.name === "type", tap = Math.floor(ms / 130) % 2;
  if (busy) for (var gy = 0; gy < 12; gy++) for (var gx = -13; gx < 13; gx++) veil(MID + gx, DESK - 21 + gy, 0x7db8ff, 0.1 + 0.05 * chance(Math.floor(ms / 200)));
  if (doing.name === "read" || doing.name === "plan") box(MID - 11, DESK - 2, 22, 2, 0x9aa4b4); // closed
  else {
    box(MID - 10, DESK - 10, 20, 10, 0x9aa4b4);
    box(MID - 10, DESK - 10, 20, 1, 0xd5dbe4);
    box(MID - 1, DESK - 6, 3, 3, busy ? 0x60a5fa : 0x6b7587);
  }
  if (busy) {
    box(MID - 15, DESK - 4 - tap, 5, 3, 0xd4754d);
    box(MID + 10, DESK - 5 + tap, 5, 3, 0xd4754d);
  }

  // Loudspeaker and notes
  var thump = s.music && Math.floor(ms / 250) % 2;
  box(MID - 31, DESK - 13, 11, 13, 0x2a2f3d);
  box(MID - 31, DESK - 13, 11, 1, 0x4a5164);
  disc(MID - 26, DESK - 5, 3, function (x, y) { dot(x, y, s.music ? 0x4ade80 : 0x566074); });
  disc(MID - 26, DESK - 5, thump ? 1 : 2, function (x, y) { dot(x, y, 0x171b26); });
  box(MID - 27, DESK - 11, 3, 1, 0x8b95a8);
  if (s.music) for (var i = 0; i < 4; i++) {
    var t = (ms / 3200 + i / 4) % 1;
    sprite(["..nn", "..n.", "..n.", "nnn.", "nnn."], Math.round(MID - 30 + Math.sin(t * 9 + i) * 7), Math.round(DESK - 18 - t * 34), { n: mix([0xffd166, 0x7ee0a1, 0x8ec5ff, 0xff9eb5][i], s.low, t * 0.8) });
  }
  if (s.music) drawLogo(s.music.app, MID - 31, DESK - 22 - (thump ? 1 : 0), 6);

  // Coffee
  if (doing.name === "coffee" && doing.t % 0.25 < 0.12) return; // the robot has it
  box(MID + 21, DESK - 6, 6, 6, 0xf1f5f9);
  box(MID + 27, DESK - 5, 2, 3, 0xf1f5f9);
  if (doing.name !== "sleep") for (i = 0; i < 5; i++) veil(MID + 23 + Math.sin(ms / 500 + i) * 1.5, DESK - 8 - i * 2, 0xffffff, 0.5 - i * 0.09);
}

// ---- Words ----
var MONTHS = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
var DAYS = ["PAZAR", "PAZARTESİ", "SALI", "ÇARŞAMBA", "PERŞEMBE", "CUMA", "CUMARTESİ"];

function two(n) { return n < 10 ? "0" + n : String(n); }
function outlined(text, x, y, color, scale) {
  [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]].forEach(function (by) { drawText(text, x + by[0] / 3, y + by[1] / 3, "#0B1020", scale); });
  drawText(text, x, y, color, scale);
}
function clock(date) {
  var left = (WIDTH - 34) / 2, month = MONTHS[date.getMonth()], day = DAYS[date.getDay()];
  outlined(two(date.getHours()), left, 2, "#FFFFFF", 2);
  if (date.getSeconds() % 2 === 0) outlined(":", left + 16, 2, "#FFFFFF", 2);
  outlined(two(date.getMinutes()), left + 20, 2, "#FFFFFF", 2);
  if (H < 150) return;
  var forms = [month + " " + day, month.slice(0, 3) + " " + day, month.slice(0, 3)].map(function (rest) { return date.getDate() + " " + rest; });
  var text = forms.filter(function (form) { return textWidth(form, 1) <= WIDTH - 2; })[0];
  outlined(text, (WIDTH - textWidth(text, 1)) / 2, 14.67, "#FFE3B0", 1);
}

function condition(code) {
  return code <= 1 ? "AÇIK" : code === 2 ? "PARÇALI" : code === 3 ? "BULUTLU" : code <= 48 ? "SİSLİ" : code >= 95 ? "FIRTINA"
    : code >= 71 && code <= 77 || code === 85 || code === 86 ? "KARLI" : "YAĞMURLU";
}
function money(raw, decimals) { return parseFloat(raw).toFixed(decimals).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

function headlines(d, n, config, now) {
  function on(id) { return n.off.indexOf(id) < 0; }
  function way(up) { return up ? "#4ADE80" : "#F87171"; }
  var list = [];
  if (n.music) [n.music.title, n.music.artist].forEach(function (text) { if (text) list.push([text, "#7EE0A1"]); });
  if (H < 150) {
    var date = new Date(now);
    list.push([date.getDate() + " " + MONTHS[date.getMonth()], "#FFE3B0"]);
  }
  if (typeof n.built === "number" && n.built > 0) list.push(["BUGÜN " + n.built + " İŞ", "#71EDD4"]);
  if (d.weather) list.push([(Math.round(d.weather.now) + 0) + "° " + condition(d.weather.code), "#93C5FD"]);
  if (d.gold && on("tr-gold-price")) list.push(["GRAM " + (d.gold.about ? "~" : "") + money(d.gold.satis, 0) + " TL", d.gold.yon === "moneyNat" ? "#FACC15" : way(d.gold.yon === "moneyUp")]);
  if (d.rates && on("currency")) {
    var rates = [["$", "USD"], ["€", "EUR"]].filter(function (one) { return d.rates[one[1]]; });
    if (rates.length) list.push([rates.map(function (one) { return one[0] + money(d.rates[one[1]].satis, 2); }).join(" "), "#E2E8F0"]);
  }
  var coin = d.crypto && on("crypto") && d.crypto.bitcoin;
  if (coin) list.push(["BTC $" + String(Math.round(coin.usd)).replace(/\B(?=(\d{3})+(?!\d))/g, ","), way(coin.usd_24h_change >= 0)]);
  if (d.quake && on("earthquake") && d.quake.mag >= 4 && now - d.quake.at < 86400000) list.push(["DEPREM " + d.quake.mag.toFixed(1), "#FB923C"]);
  return list;
}

// Cut at a word where possible, because moving text would draw the eye.
function fit(text) {
  if (textWidth(text, 1) <= WIDTH - 2) return text;
  while (textWidth(text + "..", 1) > WIDTH - 2) text = text.slice(0, -1);
  var space = text.lastIndexOf(" ");
  return (space > text.length / 2 ? text.slice(0, space) : text) + "..";
}

// One thing at a time, still; every six seconds the next one lights up from the middle. A waiting Claude Code or a meeting soon gets every other turn.
var STAY = 6000, FADE = 250, OPEN = 400;
function strip(s, d, n, config, now, ms) {
  for (var y = STRIP; y < H; y++) for (var x = 0; x < W; x++) dot(x, y, y === STRIP ? 0x3a4152 : 0x0d0f14);
  var list = headlines(d, n, config, now), turn = Math.floor(ms / STAY), item;
  if (n.agent && n.agent.state === "waiting") {
    if (turn % 2 === 0 || !list.length) item = [{ question: "CLAUDE SORUYOR", plan: "PLAN HAZIR" }[n.agent.ask] || "ONAY BEKLİYOR", "#FFB020"];
    turn = turn >> 1;
  }
  if (!item && s.left !== null && turn % 2 === 0) item = [s.left <= 0 ? "TOPLANTI ŞİMDİ" : "TOPLANTI " + Math.ceil(s.left / 60000) + " DK", s.left <= 300000 ? "#F87171" : "#FACC15"];
  else if (s.left !== null) turn = turn >> 1;
  item = item || list[turn % list.length];
  if (!item) return;
  var text = fit(item[0]), into = ms % STAY, shown = Math.min(1, (STAY - into) / FADE);
  var color = "#" + ("00000" + mix(0x0d0f14, parseInt(item[1].slice(1), 16), shown).toString(16)).slice(-6);
  drawText(text, Math.round((WIDTH - textWidth(text, 1)) / 2), HEIGHT - 6.33, color, 1);
  var open = (into + 125) / OPEN * W / 2;
  if (open < W / 2) for (x = 0; x < W; x++) {
    var far = Math.abs(x - W / 2) - open;
    if (far > 0) for (y = STRIP + 1; y < H; y++) dot(x, y, far < 2 ? 0x4b5568 : 0x0d0f14);
  }
}

// ---- All together ----
function draw(d, n, config, now) {
  var date = new Date(now), midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Without data yet, or with yesterday's, the sun keeps to about the right times.
  var weather = d.weather || { code: 1, rise: midnight + 7 * 3600000, set: midnight + 18.5 * 3600000 };
  while (weather.set < midnight) weather = { code: weather.code, now: weather.now, rise: weather.rise + 86400000, set: weather.set + 86400000 };
  var s = kind(weather.code), l = light(now, weather), hour = date.getHours();
  s.day = l.day;
  s.glow = l.glow;
  s.ms = now % 86400000;
  s.music = n.music;
  s.left = n.meeting && n.meeting - now <= 1800000 ? n.meeting - now : null;
  s.ask = n.agent && n.agent.ask;
  s.fresh = n.agent && now - n.agent.at < 25000;
  s.hat = date.getMonth() === 11 && date.getDate() >= 24 || date.getMonth() === 0 && date.getDate() === 1;
  var built = typeof n.built === "number" ? n.built : null;
  s.flash = s.storm && (s.ms % 7300 < 130 || s.ms % 7300 > 260 && s.ms % 7300 < 390);
  var mood = n.agent ? n.agent.state : hour >= 23 || hour < 7 ? n.music ? "idle" : "sleeping" : "idle";

  sky(s);
  stars(s);
  if (n.music) aurora(s, n.music);
  heavens(s, now, weather);
  if (party(date, built)) fireworks(s);
  passing(s);
  clouds(s);
  hills(s);
  if (d.gold && n.off.indexOf("tr-gold-price") < 0 && !s.storm) balloon(s, d.gold);
  houses(s, hour, built);
  crane(s, built);
  if (s.left !== null) cableCar(s, s.left);
  boulevard(s);
  falling(s);
  terrace(s, mood, s.ms);
  clock(date);
  strip(s, d, n, config, now, s.ms);
}

function render(config) {
  load(config);
  draw(data, news, config, Date.now());
}
function preview(config) {
  var at = new Date(2026, 5, 1, 19, 30).getTime();
  draw({ weather: { now: 24, code: 2, rise: at - 14 * 3600000, set: at + 1800000 } }, { agent: { state: "working" }, music: null, off: [] }, config, at);
}
