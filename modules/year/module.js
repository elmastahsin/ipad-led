// The year with one dot a day, a column per seven days, and the days left until New Year.
function daysBetween(a, b) { return Math.round((b - a) / 86400000); }

function count(now) {
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var start = new Date(now.getFullYear(), 0, 1), end = new Date(now.getFullYear() + 1, 0, 1);
  return { past: daysBetween(start, today), left: daysBetween(today, end) };
}

function draw(now) {
  var days = count(now);
  for (var d = 0; d < days.past + days.left; d++) {
    var color = d < days.past ? "#FFB000" : d > days.past ? "#475569" : now.getSeconds() % 2 ? "#FFB000" : "#FFFFFF";
    setPixel(5 + Math.floor(d / 7), d % 7, color);
  }
  var text = "YILBAŞI " + days.left + " GÜN";
  drawText(text, Math.floor((WIDTH - textWidth(text, 1)) / 2), 10, "#F1F5F9", 1);
}

function render() { draw(new Date()); }
function preview() { draw(new Date(2026, 6, 1)); }
