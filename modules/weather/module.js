// Current weather from open-meteo.com (no key needed).
var weather = null;
var lastTry = 0;
var showCity = false;

var COLORS = { y: "#FACC15", w: "#E2E8F0", g: "#94A3B8", b: "#38BDF8", d: "#64748B" };
var CLOUD = ["............", "....www.....", "...wwwww.ww.", ".wwwwwwwwwww", "wwwwwwwwwwww", "gwwwwwwwwwwg", ".gggggggggg."];
var DARK = CLOUD.map(function (row) { return row.replace(/g/g, "d").replace(/w/g, "g"); }); // it brings rain
var ICONS = {
  sun: [".....yy.....", ".y...yy...y.", "..y......y..", "....yyyy....", "...yyyyyy...", "yy.yyyyyy.yy", "yy.yyyyyy.yy", "...yyyyyy...", "....yyyy....", "..y......y..", ".y...yy...y.", ".....yy....."],
  moon: ["....www.....", "..www.......", ".www........", ".www........", "wwww........", "wwww........", "wwwww......w", ".wwwww...www", ".wwwwwwwwww.", "..wwwwwwww..", "....wwww...."],
  partly: [".......y....", "....y..y..y.", ".....yyyy...", "....yyyyyy..", "....www.yyyy", "...wwwww.ww.", ".wwwwwwwwwww", "wwwwwwwwwwww", "gwwwwwwwwwwg", ".gggggggggg."],
  cloud: ["............", "............"].concat(CLOUD),
  fog: ["............", ".gggggggggg.", "............", "gggggggg.ggg", "............", ".ggg.ggggggg", "............", "ggggggggg.g.", "............", ".gggggggggg."],
  rain: DARK,
  snow: CLOUD,
  storm: DARK.concat([".....yyy....", "....yyy.....", "...yyyyy....", ".....yy.....", "....y......."])
};

// WMO weather codes
function condition(code) {
  if (code <= 1) return ["sun", "AÇIK"];
  if (code === 2) return ["partly", "PARÇALI"];
  if (code === 3) return ["cloud", "BULUTLU"];
  if (code <= 48) return ["fog", "SİSLİ"];
  if (code >= 95) return ["storm", "FIRTINA"];
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return ["snow", "KARLI"];
  return ["rain", "YAĞMURLU"];
}

function load(config) {
  if (Date.now() - lastTry < (weather ? 600000 : 60000)) return;
  lastTry = Date.now();
  try {
    var body = httpGet("https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(config.lat) + "&longitude=" + encodeURIComponent(config.lon)
      + "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1");
    if (!body) return;
    var data = JSON.parse(body);
    weather = {
      now: data.current.temperature_2m, code: data.current.weather_code, day: data.current.is_day === 1,
      max: data.daily.temperature_2m_max[0], min: data.daily.temperature_2m_min[0]
    };
  } catch (e) {
    log("weather fetch error: " + e);
  }
}

function handleAction(id) { if (id === "toggle") showCity = !showCity; }

// "+ 0" turns a rounded -0 into 0.
function degrees(value) { return String(Math.round(value) + 0); }

// A slanting line of rain that comes out of the cloud and leaves at the bottom of the panel.
function streak(x, fallen) {
  for (var i = 0; i < 3; i++) if (fallen - i >= 0) setPixel(x - (fallen - i >> 1), 9 + fallen - i, i > 1 ? "#1D6FA5" : COLORS.b);
}

function draw(config, data, ms) {
  var state = data ? condition(data.code) : ["cloud", "--"];
  var icon = ICONS[state[0] === "sun" && !data.day ? "moon" : state[0]];
  var step = Math.floor(ms / 400), drift = data && state[0] !== "sun" ? step >> 2 & 1 : 0;
  icon.forEach(function (row, y) {
    if (state[0] === "storm" && y > 6 && step % 5 === 0) return;
    for (var x = 0; x < row.length; x++) {
      var ray = icon === ICONS.sun && (y < 3 || y > 8 || x < 2 || x > 9);
      if (COLORS[row[x]] && !(ray && (x + y + step) % 3 === 0)) setPixel(2 + x + drift, 2 + y, COLORS[row[x]]);
    }
  });
  if (state[0] === "rain") for (var i = 0; i < 3; i++) streak(5 + i * 4 + drift, (Math.floor(ms / 200) + i * 3) % 8);
  if (state[0] === "snow") for (i = 0; i < 4; i++) {
    var fallen = (step + i * 3) % 7;
    setPixel(3 + i * 3 + drift + (fallen >> 1 & 1), 9 + fallen, COLORS.w);
  }
  if (showCity || !data) {
    drawText(config.city, 18, 2, "#F1F5F9", 1);
    drawText(state[1], 18, 9, "#93C5FD", 1);
    return;
  }
  drawText(degrees(data.now) + "°", 18, 3, "#F1F5F9", 2);
  var high = degrees(data.max), low = degrees(data.min);
  drawText(high, 63 - textWidth(high, 1), 2, "#FB923C", 1);
  drawText(low, 63 - textWidth(low, 1), 9, "#38BDF8", 1);
}

function render(config) { load(config); draw(config, weather, Date.now()); }
function preview(config) { draw(config, { now: 21, code: 2, day: true, max: 24, min: 12 }, 0); }
