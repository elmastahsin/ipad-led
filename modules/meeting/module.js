// The next meeting, from an hour before it. The page passes the decrypted start times to receive().
var meetings = [];

function receive(message) { meetings = message.meetings || []; }

// The first one that didn't start more than five minutes ago.
function next(list, now) { return list.filter(function (at) { return now < at + 300000; })[0]; }

function left(ms) {
  var minutes = Math.ceil(ms / 60000);
  return minutes <= 0 ? "ŞİMDİ" : minutes >= 60 ? "1 SAAT" : minutes + " DK";
}

var PAGE = ["..r.....r..", ".rrrrrrrrr.", "rrrrrrrrrrr", "rrrrrrrrrrr", "wwwwwwwwwww", "w.ww.ww.www", "wwwwwwwwwww", "w.ww.ww.www", "wwwwwwwwwww", "w.ww.wwwwww", ".wwwwwwwww."];

function draw(at, now) {
  var ms = at - now, color = ms <= 300000 ? "#F87171" : "#FACC15";
  PAGE.forEach(function (row, y) {
    for (var x = 0; x < row.length; x++) if (row[x] !== ".") setPixel(2 + x, 2 + y, row[x] === "r" ? "#EF4444" : "#F1F5F9");
  });
  drawText("TOPLANTI", 17, 2, "#F1F5F9", 1);
  if (ms > 0 || Math.floor(now / 1000) % 2) drawText(left(ms), 17, 9, color, 1);
  // The last hour, running out
  for (var x = 0; x < Math.round(WIDTH * Math.max(0, Math.min(1, ms / 3600000))); x++) setPixel(x, 15, color);
}

function render() {
  var at = next(meetings, Date.now());
  if (at) draw(at, Date.now());
  else drawText("TOPLANTI YOK", 8, 5, "#94A3B8", 1);
}
function preview() { draw(720000, 0); }
