// Latest earthquake of magnitude 3 or more within about 550 km, from seismicportal.eu (EMSC). Not an early warning.
// Only one of 4 or more in the last 24 hours is worth a box, see quiet().
var quake = null;
var lastTry = 0;

function load(config) {
  if (Date.now() - lastTry < 120000) return;
  lastTry = Date.now();
  try {
    var body = httpGet("https://www.seismicportal.eu/fdsnws/event/1/query?format=json&limit=1&orderby=time&minmag=3&maxradius=5&lat="
      + encodeURIComponent(config.lat) + "&lon=" + encodeURIComponent(config.lon));
    if (!body) return;
    var p = JSON.parse(body).features[0].properties;
    quake = { mag: p.mag, at: Date.parse(p.time), km: distance(+config.lat, +config.lon, p.lat, p.lon) };
  } catch (e) {
    log("earthquake fetch error: " + e);
  }
}

function distance(lat1, lon1, lat2, lon2) {
  var rad = Math.PI / 180;
  var a = Math.pow(Math.sin((lat2 - lat1) * rad / 2), 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.pow(Math.sin((lon2 - lon1) * rad / 2), 2);
  return Math.round(12742 * Math.asin(Math.sqrt(a)));
}

function ago(ms) {
  var minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return minutes + " DK ÖNCE";
  if (minutes < 1440) return Math.floor(minutes / 60) + " SA ÖNCE";
  return Math.floor(minutes / 1440) + " GÜN";
}

function draw(q, now) {
  var color = !q ? "#64748B" : q.mag >= 5 ? "#EF4444" : q.mag >= 4 ? "#FB923C" : "#FACC15";
  drawText(q ? q.mag.toFixed(1) : "--", 2, 3, color, 2);
  drawText("DEPREM", 25, 2, "#F1F5F9", 1);
  if (!q) return;
  var part = Math.floor(now / 4000) % 3;
  if (part === 2) trace(q.mag, now);
  else drawText(part ? ago(now - q.at) : q.km + " KM", 25, 9, "#93C5FD", 1);
}

// A seismograph: the shock runs through from right to left, higher for a stronger earthquake.
function trace(mag, now) {
  for (var x = 25, last = 0; x < 62; x++) {
    var t = x - 62 + now % 4000 / 40, high = t < 0 ? 0 : Math.min(3, mag / 2) * Math.exp(-t / 14);
    var y = Math.round((Math.sin(t * 1.3) + Math.sin(t * 2.9)) * 0.7 * high);
    for (var from = Math.min(last, y); from <= Math.max(last, y); from++) setPixel(x, 11 + from, high > 0.5 ? "#FB923C" : "#475569");
    last = y;
  }
}

function quiet() { return !quake || quake.mag < 4 || Date.now() - quake.at > 86400000; }

function render(config) { load(config); draw(quake, Date.now()); }
function preview() { draw({ mag: 3.6, km: 340, at: 0 }, 8000); }
