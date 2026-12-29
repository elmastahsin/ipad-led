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
var news = { agent: null, music: null, off: [], built: null };
var tries = {}, poked = 0;

var grownAt = 0; // when the latest floor came

function receive(message) {
  if (news.built !== null && message.built > news.built) grownAt = Date.now();
  news = message;
}
function handleAction(id) { if (id === "poke") poked = Date.now(); }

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
    return "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true";
  }, read: function (a) { return a.bitcoin; } },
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
  } catch (e) {
    log("scene " + due.key + ": " + e);
  }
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
  var top = mix(mix(0x060a1c, 0x2f7fd0, s.day), 0x5a3f86, s.glow * 0.55);
  var low = mix(mix(0x16204a, 0xa9d8f5, s.day), 0xff8a4a, s.glow * 0.9);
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
      box(wx, wy, 3, 3, lit ? (chance(id) > 0.25 ? 0xffc766 : 0x9fd0ff) : mix(wall, 0x0a1020, 0.55));
    }
  });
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
  robot(s, mood, ms);
  desk(s, mood, ms);
  var breath = Math.floor(ms / 1200) % 2;
  var fur = mix(0x7d5230, 0xe39a4a, 0.3 + s.day * 0.7);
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
  box(MID, DESK - 40, 1, 40, 0xc9ced8);
  for (var y = 0; y < 8; y++) {
    var half = Math.round(Math.sqrt(1 - Math.pow((8 - y) / 9, 2)) * 32);
    for (var x = -half; x <= half; x++) dot(MID + x, DESK - 44 + y, s.snow && y < 2 ? 0xffffff : Math.floor((x + 40) / 10) % 2 ? 0xe4573d : 0xf6ead7);
  }
}

// mood: working, waiting, done, sleeping or idle; s.music while something plays
function robot(s, mood, ms) {
  var beat = s.music ? Math.floor(ms / 250) % 4 : 0;
  var x = MID - 12 + (s.music ? [-2, 0, 2, 0][beat] : 0), y = DESK - 27 + (s.music ? beat % 2 * 2 : mood === "sleeping" ? 3 : Math.floor(ms / 900) % 2);
  if (Date.now() - poked < 1200) y -= Math.round(8 * Math.sin((Date.now() - poked) / 1200 * Math.PI));
  var dim = 1 - s.day, shell = mix(0xf08a5d, 0x8a4a48, dim * 0.35), edge = mix(shell, 0x000000, 0.25);
  var lamp = { working: 0x60a5fa, waiting: 0xffb020, done: 0x4ade80, sleeping: 0x475569, idle: 0xe2e8f0 }[mood];

  // Body and arms
  box(x + 5, y + 17, 14, 12, shell);
  box(x + 10, y + 20, 4, 3, lamp);
  var wave = Math.floor(ms / 220) % 2, up = mood === "done" || s.music && beat < 2;
  arm(x + 2, y + 18, -1, up ? 2 : 0);
  arm(x + 19, y + 18, 1, mood === "waiting" ? 2 + wave : up || s.music && beat >= 2 ? 2 : 0);
  function arm(ax, ay, side, pose) {
    if (!pose) return box(ax, ay, 3, 9, edge);
    box(ax, ay, 3, 3, edge);
    box(ax + side * 3, ay - 3, 3, 5, edge);
    box(ax + side * 6, ay - 9, 3, 7, edge);
    box(ax + side * (pose === 3 ? 9 : 6), ay - 15, 3, 7, edge);
    box(ax + side * (pose === 3 ? 9 : 6) - 1, ay - 19, 5, 5, shell);
  }

  // Antenna, or a red hat from 24 December to New Year's Day; head and screen
  if (s.hat) {
    for (var row = 0; row < 9; row++) box(x + 4 + row, y - 1 - row, 16 - row * 1.6, 1, row ? 0xd62839 : 0xf8fafc);
    box(x + 3, y - 2, 18, 2, 0xf8fafc);
    box(x + 13, y - 12, 4, 4, mood !== "waiting" || wave ? lamp : 0xf8fafc);
  } else {
    box(x + 11, y - 5, 2, 5, edge);
    if (mood !== "waiting" || wave) box(x + 10, y - 8, 4, 4, lamp);
  }
  box(x + 1, y, 22, 17, shell);
  box(x, y + 2, 24, 13, shell);
  box(x + 1, y + 16, 22, 1, edge);
  box(x + 3, y + 3, 18, 11, 0x141a2b);
  var blink = Math.floor(ms / 160) % 26 === 0, eye = 0xf1f5f9, down = mood === "working" ? 2 : 0;
  [x + 6, x + 14].forEach(function (ex) {
    if (mood === "sleeping" || blink) return box(ex, y + 8, 4, 1, eye);
    if (mood === "done") return [[0, 1], [1, 0], [2, 0], [3, 1]].forEach(function (p) { box(ex + p[0], y + 6 + p[1], 1, 2, eye); });
    box(ex, y + 5 + down, 4, 4, eye);
    if (mood !== "working") box(ex + 1 + (Math.floor(ms / 3000) % 3 - 1), y + 6, 2, 2, 0x141a2b);
  });
  if (mood === "done" || s.music) box(x + 10, y + 11, 4, 1, eye);

  if (mood === "waiting") bubble(x - 19, y - 9, function (bx, by) { box(bx + 6, by + 2, 3, 5, 0xd9480f); box(bx + 6, by + 8, 3, 2, 0xd9480f); });
  if (mood === "done") bubble(x - 19, y - 9, function (bx, by) { for (var i = 0; i < 9; i++) box(bx + 3 + i, by + (i < 3 ? 5 + i : 10 - i) - 1, 1, 3, 0x15803d); });
  if (mood === "sleeping") [0, 1, 2].forEach(function (i) {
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

function desk(s, mood, ms) {
  var wood = mix(0x4a3030, 0xb57a4c, 0.35 + s.day * 0.65), dark = mix(wood, 0x000000, 0.35);
  box(MID - 34, DESK, 68, 3, wood);
  box(MID - 34, DESK + 3, 68, 1, dark);
  box(MID - 31, DESK + 4, 3, 10, dark);
  box(MID + 28, DESK + 4, 3, 10, dark);

  // The laptop, seen from behind; its light flickers while the robot types.
  var busy = mood === "working", tap = Math.floor(ms / 130) % 2;
  if (busy) for (var gy = 0; gy < 12; gy++) for (var gx = -13; gx < 13; gx++) veil(MID + gx, DESK - 21 + gy, 0x7db8ff, 0.1 + 0.05 * chance(Math.floor(ms / 200)));
  box(MID - 10, DESK - 10, 20, 10, 0x9aa4b4);
  box(MID - 10, DESK - 10, 20, 1, 0xd5dbe4);
  box(MID - 1, DESK - 6, 3, 3, busy ? 0x60a5fa : 0x6b7587);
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

  // Coffee
  box(MID + 21, DESK - 6, 6, 6, 0xf1f5f9);
  box(MID + 27, DESK - 5, 2, 3, 0xf1f5f9);
  if (mood !== "sleeping") for (i = 0; i < 5; i++) veil(MID + 23 + Math.sin(ms / 500 + i) * 1.5, DESK - 8 - i * 2, 0xffffff, 0.5 - i * 0.09);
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
  if (d.weather) list.push([config.city + " " + (Math.round(d.weather.now) + 0) + "° " + condition(d.weather.code), "#93C5FD"]);
  if (d.gold && on("tr-gold-price")) list.push(["GRAM " + money(d.gold.satis, 0) + " TL", d.gold.yon === "moneyNat" ? "#FACC15" : way(d.gold.yon === "moneyUp")]);
  if (d.rates && on("currency")) ["USD", "EUR"].forEach(function (code) { if (d.rates[code]) list.push([code + " " + money(d.rates[code].satis, 2), way(d.rates[code].yon !== "moneyDown")]); });
  if (d.crypto && on("crypto")) list.push(["BTC $" + String(Math.round(d.crypto.usd)).replace(/\B(?=(\d{3})+(?!\d))/g, ","), way(d.crypto.usd_24h_change >= 0)]);
  if (d.quake && on("earthquake") && now - d.quake.at < 86400000) list.push(["DEPREM " + d.quake.mag.toFixed(1), "#FB923C"]);
  return list;
}

// Cut at a word where possible, because moving text would draw the eye.
function fit(text) {
  if (textWidth(text, 1) <= WIDTH - 2) return text;
  while (textWidth(text + "..", 1) > WIDTH - 2) text = text.slice(0, -1);
  var space = text.lastIndexOf(" ");
  return (space > text.length / 2 ? text.slice(0, space) : text) + "..";
}

// One thing at a time, still, with a soft change every ten seconds. A waiting Claude Code gets every other turn.
var STAY = 10000, FADE = 500;
function strip(d, n, config, now, ms) {
  for (var y = STRIP; y < H; y++) for (var x = 0; x < W; x++) dot(x, y, y === STRIP ? 0x3a4152 : 0x0d0f14);
  var list = headlines(d, n, config, now), turn = Math.floor(ms / STAY), item;
  if (n.agent && n.agent.state === "waiting") {
    if (turn % 2 === 0 || !list.length) item = ["CLAUDE BEKLİYOR", "#FFB020"];
    turn = turn >> 1;
  }
  item = item || list[turn % list.length];
  if (!item) return;
  var text = fit(item[0]), into = ms % STAY, shown = Math.min(1, (into + 125) / FADE, (STAY - into) / FADE);
  var color = "#" + ("00000" + mix(0x0d0f14, parseInt(item[1].slice(1), 16), shown).toString(16)).slice(-6);
  drawText(text, Math.round((WIDTH - textWidth(text, 1)) / 2), HEIGHT - 6.33, color, 1);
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
  falling(s);
  terrace(s, mood, s.ms);
  clock(date);
  strip(d, n, config, now, s.ms);
}

function render(config) {
  load(config);
  draw(data, news, config, Date.now());
}
function preview(config) {
  var at = new Date(2026, 5, 1, 19, 30).getTime();
  draw({ weather: { now: 24, code: 2, rise: at - 14 * 3600000, set: at + 1800000 } }, { agent: { state: "working" }, music: null, off: [] }, config, at);
}
