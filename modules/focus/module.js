// Work timer followed by a break. A tap starts it, another tap resets it.
var startedAt = null;

var TOMATO = [".....g......", "...g.g.g....", "....ggg.....", "..rrrgrrr...", ".rrrrrrrrr..", "rrwrrrrrrrr.", "rrwrrrrrrrr.", "rrrrrrrrrrr.", "rrrrrrrrrrr.", ".rrrrrrrrr..", "..rrrrrrr..."];
var COLORS = { g: "#22C55E", r: "#EF4444", w: "#FCA5A5" };

function handleAction(id) { if (id === "toggle") startedAt = startedAt === null ? Date.now() : null; }

// Phase and time left, `elapsed` milliseconds after the start.
function phase(elapsed, work, rest) {
  if (elapsed < work) return { name: "work", left: work - elapsed, total: work };
  if (elapsed < work + rest) return { name: "rest", left: work + rest - elapsed, total: rest };
  return null;
}

function clock(ms) {
  var seconds = Math.ceil(ms / 1000), m = Math.floor(seconds / 60), s = seconds % 60;
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

function draw(state, work) {
  TOMATO.forEach(function (row, y) {
    for (var x = 0; x < row.length; x++) if (COLORS[row[x]]) setPixel(3 + x, 2 + y, COLORS[row[x]]);
  });
  var color = !state ? "#94A3B8" : state.name === "work" ? "#F1F5F9" : "#4ADE80";
  drawText(clock(state ? state.left : work), 21, 3, color, 2);
  if (state) for (var x = 0; x < Math.round(WIDTH * state.left / state.total); x++) setPixel(x, 15, state.name === "work" ? "#EF4444" : "#22C55E");
}

function render(config) {
  var work = config.work * 60000;
  var state = startedAt === null ? null : phase(Date.now() - startedAt, work, config.rest * 60000);
  if (!state) startedAt = null;
  draw(state, work);
}
function preview() { draw({ name: "work", left: 754000, total: 1500000 }); }
