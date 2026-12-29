// What Claude Code on the Mac is doing. The page passes the decrypted state to receive().
var state = "working", ask = null;
var ASKS = { question: "SORU VAR", permission: "ONAY İSTER", plan: "PLAN HAZIR" };

var LOOKS = {
  waiting: { text: "BEKLİYOR", color: "#FB923C" },
  working: { text: "ÇALIŞIYOR", color: "#60A5FA" },
  done: { text: "BİTTİ", color: "#4ADE80" }
};
var ROBOT = [".....c.....", ".....c.....", ".ccccccccc.", ".c.......c.", "cc.ee.ee.cc", "cc.ee.ee.cc", ".c.......c.", ".c..ccc..c.", ".ccccccccc.", "...c...c...", "..cc...cc.."];

function receive(message) {
  if (LOOKS[message.state]) state = message.state;
  ask = message.ask;
}

function draw(state, ms) {
  var look = LOOKS[state], blink = state === "waiting" && Math.floor(ms / 500) % 2;
  var eyes = state === "working" && Math.floor(ms / 500) % 8 === 0 ? "#000000" : "#F1F5F9";
  ROBOT.forEach(function (row, y) {
    for (var x = 0; x < row.length; x++) if (row[x] !== ".") setPixel(2 + x, 2 + y, row[x] === "e" ? eyes : look.color);
  });
  drawText("CLAUDE", 17, 2, "#F1F5F9", 1);
  if (!blink) drawText(state === "waiting" && ASKS[ask] || look.text, 17, 9, look.color, 1);
}

function render() { draw(state, Date.now()); }
function preview() { draw("waiting", 0); }
