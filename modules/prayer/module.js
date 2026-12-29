// Next prayer time and the time left, from aladhan.com with the Diyanet method.
var times = [];
var lastTry = 0;

var NAMES = { Fajr: "İMSAK", Sunrise: "GÜNEŞ", Dhuhr: "ÖĞLE", Asr: "İKİNDİ", Maghrib: "AKŞAM", Isha: "YATSI" };
var MOON = ["....yyy.....", "..yyy.......", ".yyy......y.", ".yy......yyy", "yyy.......y.", "yyy.........", "yyy.........", "yyyy........", ".yyyy.....y.", ".yyyyyyyyyy.", "..yyyyyyyy..", "....yyyy...."];

function two(n) { return n < 10 ? "0" + n : String(n); }

function parse(timings, day) {
  return Object.keys(NAMES).map(function (key) {
    var clock = timings[key].slice(0, 5).split(":");
    return { name: NAMES[key], at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), +clock[0], +clock[1]).getTime() };
  });
}

function next(now) { return times.filter(function (t) { return t.at > now; })[0]; }

function load(config, now) {
  if (next(now) || now - lastTry < 60000) return;
  lastTry = now;
  // After the last prayer of today, tomorrow's times are needed.
  for (var ahead = 0; ahead < 2 && !next(now); ahead++) {
    var day = new Date(now);
    day.setDate(day.getDate() + ahead);
    try {
      var body = httpGet("https://api.aladhan.com/v1/timings/" + two(day.getDate()) + "-" + two(day.getMonth() + 1) + "-" + day.getFullYear()
        + "?latitude=" + encodeURIComponent(config.lat) + "&longitude=" + encodeURIComponent(config.lon) + "&method=13");
      if (!body) return;
      times = parse(JSON.parse(body).data.timings, day);
    } catch (e) {
      log("prayer fetch error: " + e);
      return;
    }
  }
}

function left(ms) {
  var minutes = Math.ceil(ms / 60000), hours = Math.floor(minutes / 60);
  return (hours ? hours + " SA " : "") + minutes % 60 + " DK";
}

function draw(prayer, now) {
  MOON.forEach(function (row, y) {
    for (var x = 0; x < row.length; x++) if (row[x] === "y") setPixel(2 + x, 2 + y, "#FACC15");
  });
  if (!prayer) return drawText("--:--", 18, 5, "#94A3B8", 1);
  var at = new Date(prayer.at), clock = two(at.getHours()) + ":" + two(at.getMinutes());
  drawText(prayer.name, 18, 2, "#F1F5F9", 1);
  drawText(clock, 63 - textWidth(clock, 1), 2, "#34D399", 1);
  drawText(left(prayer.at - now), 18, 9, "#93C5FD", 1);
}

function render(config) {
  var now = Date.now();
  load(config, now);
  draw(next(now), now);
}
function preview() { draw({ name: "İKİNDİ", at: new Date(2026, 0, 1, 15, 17).getTime() }, new Date(2026, 0, 1, 14, 5).getTime()); }
