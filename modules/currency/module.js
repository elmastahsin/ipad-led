// Dollar and euro selling prices in lira, from genelpara.com.
var rates = null;
var lastTry = 0;

function load() {
  // The gold module uses most of the site's 1000 requests a day, so this one asks every 10 minutes.
  if (Date.now() - lastTry < (rates ? 600000 : 60000)) return;
  lastTry = Date.now();
  try {
    var body = httpGet("https://api.genelpara.com/json/?list=doviz&sembol=USD,EUR");
    if (!body) return rates && !rates.about ? null : spare();
    var answer = JSON.parse(body);
    if (answer.success) rates = answer.data;
  } catch (e) {
    log("currency fetch error: " + e);
  }
}

// When genelpara.com refuses: what a bitcoin costs in each currency gives their rates.
function spare() {
  var body = httpGet("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,ripple,pax-gold&vs_currencies=usd,eur,try&include_24hr_change=true");
  if (!body) return;
  var coin = JSON.parse(body).bitcoin;
  rates = { about: true, USD: { satis: coin["try"] / coin.usd }, EUR: { satis: coin["try"] / coin.eur } };
}

function price(raw) {
  var value = parseFloat(raw);
  return isNaN(value) ? "--" : value.toFixed(2).replace(".", ",");
}

function row(y, code, color) {
  var rate = rates && rates[code], text = price(rate && rate.satis);
  drawText(code, 3, y, color, 1);
  drawText(text, 47 - textWidth(text, 1), y, "#F1F5F9", 1);
  if (!rate) return;
  var up = rate.yon === "moneyUp", down = rate.yon === "moneyDown";
  var hop = Math.floor(Date.now() / 500) % 2 ? up ? -1 : 1 : 0; // the arrow moves its way
  for (var i = 0; i < 3; i++) {
    if (!up && !down) setPixel(54 + i, y + 2, "#64748B");
    else for (var x = 2 - i; x <= 2 + i; x++) setPixel(53 + x, y + hop + (up ? 1 + i : 3 - i), up ? "#22C55E" : "#EF4444");
  }
}

function draw() {
  row(2, "USD", "#4ADE80");
  row(9, "EUR", "#60A5FA");
}
function render() { load(); draw(); }
function preview() { rates = { USD: { satis: "51.68", yon: "moneyUp" }, EUR: { satis: "55.29", yon: "moneyDown" } }; draw(); }
