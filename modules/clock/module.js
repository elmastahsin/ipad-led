// Large clock for the 64x27 top panel: time at scale 3, date below.
var MONTHS = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
var DAYS = ["PAZAR", "PAZARTESİ", "SALI", "ÇARŞAMBA", "PERŞEMBE", "CUMA", "CUMARTESİ"];
var SHORT_DAYS = ["PAZ", "PZT", "SAL", "ÇAR", "PER", "CUM", "CMT"];

// The longest form of the date that fits the panel.
function dateText(date) {
  var month = MONTHS[date.getMonth()], day = DAYS[date.getDay()], short = SHORT_DAYS[date.getDay()];
  var forms = [[month, day], [month.slice(0, 3), day], [month, short], [month.slice(0, 3), short]];
  for (var i = 0; i < forms.length; i++) {
    var text = date.getDate() + " " + forms[i].join(" ");
    if (textWidth(text, 1) <= WIDTH) return text;
  }
}

function two(n) { return n < 10 ? "0" + n : String(n); }

function draw(config, date) {
  drawText(two(date.getHours()), 6, 1, config.color, 3);
  if (date.getSeconds() % 2 === 0) drawText(":", 30, 1, config.color, 3);
  drawText(two(date.getMinutes()), 36, 1, config.color, 3);
  var text = dateText(date);
  drawText(text, Math.floor((WIDTH - textWidth(text, 1)) / 2), 20, "#94A3B8", 1);
}

function render(config) { draw(config, new Date()); }
function preview(config) { draw(config, new Date(2026, 0, 1, 10, 9)); }
