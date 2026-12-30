// What plays on YouTube on the Mac. The page passes the decrypted song to receive().
var song = { title: "", artist: "" };
var since = 0;

// Letters the LED font has or can derive; the rest, such as emoji, is dropped.
function clean(text) {
  return String(text || "").replace(/[‘’´`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\u0020-\u024F]/g, " ").replace(/\s+/g, " ").trim();
}

function receive(track) {
  if (!track.title) return; // stopped
  var title = clean(track.title) || "MÜZİK", artist = clean(track.artist);
  if (title !== song.title) since = Date.now();
  song = { title: title, artist: artist, app: track.app };
}

// Text in the space right of the bars; text that is too long scrolls round.
function line(text, y, color, ms) {
  var room = WIDTH - 14, width = textWidth(text, 1);
  if (width <= room) return drawText(text, 14, y, color, 1);
  var loop = width + 12, shift = Math.floor(Math.max(0, ms - 2000) / 150) % loop;
  drawText(text, 14 - shift, y, color, 1);
  drawText(text, 14 - shift + loop, y, color, 1);
}

function draw(song, ms) {
  line(song.title, 2, "#F1F5F9", ms);
  line(song.artist, 9, "#93C5FD", ms);
  for (var y = 0; y < HEIGHT; y++) for (var x = 0; x < 13; x++) setPixel(x, y, "#000000");
  var top = drawLogo(song.app, 19, 12, 9) ? 2 : 4; // the bars are lower under a logo
  for (var bar = 0; bar < 3; bar++) {
    var height = top - 1 + Math.round(top * (1 + Math.sin(ms / (170 + bar * 60) + bar * 2)));
    for (var h = 0; h < height; h++) for (var w = 0; w < 2; w++) setPixel(2 + bar * 3 + w, 13 - h, h > 8 ? "#EF4444" : h > 5 ? "#FACC15" : "#22C55E");
  }
}

function render() { draw(song, Date.now() - since); }
function preview() { draw({ title: "SONG", artist: "ARTIST", app: "youtube" }, 0); }
