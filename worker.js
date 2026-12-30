// Runs one DevPixel module. A worker per module keeps their globals apart and lets httpGet block safely.
(function () {
  importScripts("font.js");
  var params = location.search.slice(1).split("&"); // module id, panel height, width if not 64
  // A module's pixel is DOTS x DOTS LEDs, so that text can have finer letters. OFF: grey of an unlit LED.
  var W = Number(params[2]) || 64, H = Number(params[1]), DOTS = 3, OFF = 18;
  var pixels = new Uint8ClampedArray(W * H * DOTS * DOTS * 4), dark = new Uint8ClampedArray(pixels.length);
  for (var i = 0; i < dark.length; i++) dark[i] = i % 4 === 3 ? 255 : OFF;

  function light(x, y, size, color) {
    var rgb = parseInt(String(color || "#FFFFFF").slice(1), 16);
    var r = Math.max(OFF, rgb >> 16 & 255), g = Math.max(OFF, rgb >> 8 & 255), b = Math.max(OFF, rgb & 255);
    for (var py = Math.max(0, y); py < Math.min(H * DOTS, y + size); py++) for (var px = Math.max(0, x); px < Math.min(W * DOTS, x + size); px++) {
      var at = (py * W * DOTS + px) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
  }

  // Large text has glyphs of its own where the font has them, else the small ones are enlarged.
  var parsed = {};
  function glyph(ch, scale) {
    if (parsed[scale + ch]) return parsed[scale + ch];
    var small = LED_FONT[1], base = small[ch] ? ch : ch.normalize("NFD")[0]; // É becomes E
    if (!small[base]) base = "?";
    var own = LED_FONT[scale] && LED_FONT[scale][base];
    var numbers = (own || small[base]).split(" ").map(function (n) { return parseInt(n, 36); });
    return parsed[scale + ch] = { width: numbers[0], rows: numbers.slice(1), dot: own ? 1 : scale, bits: numbers[0] * DOTS * (own ? scale : 1) };
  }
  function letters(text, scale) { return String(text).toUpperCase().split("").map(function (ch) { return glyph(ch, scale); }); }

  self.LEDS = { data: pixels, width: W * DOTS, height: H * DOTS }; // for modules that draw single LEDs
  self.WIDTH = W;
  self.HEIGHT = H;
  self.LANGUAGE = "tr";
  self.log = function (text) { console.log(params[0] + ": " + text); };

  self.setPixel = function (x, y, color) { light(Math.floor(x) * DOTS, Math.floor(y) * DOTS, DOTS, color); };
  self.fill = function (color) { light(0, 0, Math.max(W, H) * DOTS, color); };
  self.clear = function () { pixels.set(dark); };

  self.textWidth = function (text, scale) {
    var width = letters(text, 1).reduce(function (sum, g) { return sum + g.width + 1; }, 0);
    return Math.max(0, width - 1) * (scale || 1);
  };
  self.drawText = function (text, x, y, color, scale) {
    scale = scale || 1;
    letters(text, scale).forEach(function (g) {
      var left = Math.round(x * DOTS), top = Math.round((y - 2 * scale) * DOTS);
      if (left < W * DOTS && left + g.bits * g.dot > 0) g.rows.forEach(function (row, r) {
        for (var c = 0; c < g.bits; c++) if (row >> (g.bits - 1 - c) & 1) light(left + c * g.dot, top + r * g.dot, g.dot, color);
      });
      x += (g.width + 1) * scale;
    });
  };

  // The sign of the app that plays, round a middle given in LEDs and r high to each side. Returns false for an unknown app.
  self.drawLogo = function (app, cx, cy, r) {
    if (app !== "youtube" && app !== "ytmusic") return false;
    var wide = app === "youtube" ? Math.round(r * 1.4) : r;
    for (var y = -r; y <= r; y++) for (var x = -wide; x <= wide; x++) {
      var far = Math.sqrt(x * x + y * y), corner = Math.max(0, Math.abs(x) - wide + r / 3) + Math.max(0, Math.abs(y) - r + r / 3);
      if (app === "youtube" ? corner > r / 3 + 0.5 : far > r + 0.3) continue;
      var size = app === "youtube" ? r * 0.65 : r * 0.5, play = x >= -size * 0.6 && Math.abs(y) <= (size - x) * 0.6, ring = app === "ytmusic" && Math.abs(far - r * 0.68) < 0.5;
      light(cx + x, cy + y, 1, play || ring ? "#FFFFFF" : "#FF0000");
    }
    return true;
  };

  function get(url, timeout) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, false);
    xhr.timeout = timeout;
    xhr.send();
    return xhr.status >= 200 && xhr.status < 300 ? xhr.responseText : null;
  }
  // An address is asked every five minutes at most, whatever the module wants, also after a refusal: some sources
  // allow a household only so many requests a day. A failed connection may be tried again at once.
  var answers = {}, REST = 300000;
  self.httpGet = function (url) {
    var known = answers[url];
    if (!known || Date.now() - known.at >= REST) known = answers[url] = { body: get(url, 10000), at: Date.now() };
    return known.body;
  };

  var folder = "modules/" + params[0] + "/";
  var manifest = JSON.parse(get(folder + "manifest.json", 10000));
  var config = {};
  manifest.inputs.forEach(function (input) { config[input.key] = input.default; });

  importScripts(folder + "module.js");

  var quiet = true;
  function frame() {
    self.clear();
    try { self.render(config); } catch (e) { self.log(e); }
    self.postMessage(pixels);
    // A module that has nothing worth a box says so with quiet().
    if (self.quiet && self.quiet() !== quiet) self.postMessage(quiet = !quiet);
  }
  self.onmessage = function (e) {
    if (typeof e.data === "string") self.handleAction(e.data);
    else self.receive(e.data);
    frame();
  };
  setInterval(frame, manifest.refreshInterval * 1000);
  frame();
})();
