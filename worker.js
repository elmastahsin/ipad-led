// Runs one DevPixel module. A worker per module keeps their globals apart and lets httpGet block safely.
(function () {
  var params = location.search.slice(1).split("&"); // module id, panel height
  var W = 64, H = Number(params[1]), OFF = 26; // OFF: grey of an unlit LED
  var pixels = new Uint8ClampedArray(W * H * 4);

  // 5 rows per glyph. The app's own font is not public; sizes follow the modules' preview images.
  var FONT = {
    A: ".#.|#.#|###|#.#|#.#", B: "##.|#.#|##.|#.#|##.", C: "###|#..|#..|#..|###", D: "##.|#.#|#.#|#.#|##.",
    E: "###|#..|##.|#..|###", F: "###|#..|##.|#..|#..", G: "###|#..|#.#|#.#|###", H: "#.#|#.#|###|#.#|#.#",
    I: "###|.#.|.#.|.#.|###", J: "..#|..#|..#|#.#|###", K: "#.#|#.#|##.|#.#|#.#", L: "#..|#..|#..|#..|###",
    M: "#...#|##.##|#.#.#|#...#|#...#", N: "#..#|##.#|#.##|#..#|#..#", O: "###|#.#|#.#|#.#|###", P: "###|#.#|###|#..|#..",
    Q: "###|#.#|#.#|###|..#", R: "##.|#.#|##.|#.#|#.#", S: "###|#..|###|..#|###", T: "###|.#.|.#.|.#.|.#.",
    U: "#.#|#.#|#.#|#.#|###", V: "#.#|#.#|#.#|#.#|.#.", W: "#...#|#...#|#.#.#|##.##|#...#", X: "#.#|#.#|.#.|#.#|#.#",
    Y: "#.#|#.#|.#.|.#.|.#.", Z: "###|..#|.#.|#..|###",
    0: "###|#.#|#.#|#.#|###", 1: ".#.|##.|.#.|.#.|###", 2: "###|..#|###|#..|###", 3: "###|..#|###|..#|###",
    4: "#.#|#.#|###|..#|..#", 5: "###|#..|###|..#|###", 6: "###|#..|###|#.#|###", 7: "###|..#|..#|..#|..#",
    8: "###|#.#|###|#.#|###", 9: "###|#.#|###|..#|###",
    " ": "..|..|..|..|..", ".": ".|.|.|.|#", ",": "..|..|..|.#|#.", ":": ".|#|.|#|.", "-": "...|...|###|...|...",
    "+": "...|.#.|###|.#.|...", "$": ".##|##.|.#.|.##|##.", "°": ".#.|#.#|.#.|...|...", "%": "#.#|..#|.#.|#..|#.#", "/": "..#|..#|.#.|#..|#..",
    "?": "###|..#|.#.|...|.#.", "!": "#|#|#|.|#", "(": ".#|#.|#.|#.|.#", ")": "#.|.#|.#|.#|#."
  };
  // Turkish letters: base letter plus marks as [x, y] from its top left.
  var MARKED = {
    "İ": ["I", [[1, -2]]], "Ş": ["S", [[1, 5]]], "Ç": ["C", [[1, 5]]],
    "Ğ": ["G", [[1, -2]]], "Ü": ["U", [[0, -2], [2, -2]]], "Ö": ["O", [[0, -2], [2, -2]]]
  };

  function glyph(ch) {
    var marked = MARKED[ch];
    return { rows: (FONT[marked ? marked[0] : ch] || FONT["?"]).split("|"), marks: marked ? marked[1] : [] };
  }
  function letters(text) { return String(text).toUpperCase().split("").map(glyph); }

  self.WIDTH = W;
  self.HEIGHT = H;
  self.LANGUAGE = "tr";
  self.log = function (text) { console.log(params[0] + ": " + text); };

  self.setPixel = function (x, y, color) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!(x >= 0 && x < W && y >= 0 && y < H)) return;
    var rgb = parseInt(String(color || "#FFFFFF").slice(1), 16), at = (y * W + x) * 4;
    pixels[at] = Math.max(OFF, rgb >> 16 & 255);
    pixels[at + 1] = Math.max(OFF, rgb >> 8 & 255);
    pixels[at + 2] = Math.max(OFF, rgb & 255);
  };
  self.fill = function (color) {
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) self.setPixel(x, y, color);
  };
  self.clear = function () { self.fill("#000000"); };

  self.textWidth = function (text, scale) {
    var width = letters(text).reduce(function (sum, g) { return sum + g.rows[0].length + 1; }, 0);
    return Math.max(0, width - 1) * (scale || 1);
  };
  self.drawText = function (text, x, y, color, scale) {
    scale = scale || 1;
    function dot(gx, gy) {
      for (var i = 0; i < scale * scale; i++) self.setPixel(x + gx * scale + i % scale, y + gy * scale + Math.floor(i / scale), color);
    }
    letters(text).forEach(function (g) {
      g.rows.forEach(function (row, r) {
        for (var c = 0; c < row.length; c++) if (row[c] === "#") dot(c, r);
      });
      g.marks.forEach(function (m) { dot(m[0], m[1]); });
      x += (g.rows[0].length + 1) * scale;
    });
  };

  function get(url, timeout) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, false);
    xhr.timeout = timeout;
    xhr.send();
    return xhr.status >= 200 && xhr.status < 300 ? xhr.responseText : null;
  }
  self.httpGet = function (url) { return get(url, 10000); };

  var folder = "modules/" + params[0] + "/";
  var manifest = JSON.parse(get(folder + "manifest.json", 10000));
  var config = {};
  manifest.inputs.forEach(function (input) { config[input.key] = input.default; });
  for (var i = 3; i < pixels.length; i += 4) pixels[i] = 255;

  importScripts(folder + "module.js");

  function frame() {
    self.clear();
    try { self.render(config); } catch (e) { self.log(e); }
    self.postMessage(pixels);
  }
  self.onmessage = function (e) {
    self.handleAction(e.data);
    frame();
  };
  setInterval(frame, manifest.refreshInterval * 1000);
  frame();
})();
