// The address is the same in every module that asks here, so that the browser can answer from its cache.
// Bitcoin and ether in dollars with the 24-hour direction, from coingecko.com.
var prices = null;
var lastTry = 0;

function load() {
  if (Date.now() - lastTry < (prices ? 300000 : 60000)) return;
  lastTry = Date.now();
  try {
    var body = httpGet("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,pax-gold&vs_currencies=usd,eur,try&include_24hr_change=true");
    if (body) prices = JSON.parse(body);
  } catch (e) {
    log("crypto fetch error: " + e);
  }
}

function dollars(value) { return "$" + (value < 100 ? value.toFixed(2) : String(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

function row(y, code, coin, color) {
  var text = coin ? dollars(coin.usd) : "--";
  drawText(code, 3, y, color, 1);
  drawText(text, 49 - textWidth(text, 1), y, "#F1F5F9", 1);
  if (!coin) return;
  var up = coin.usd_24h_change >= 0, hop = Math.floor(Date.now() / 500) % 2 ? up ? -1 : 1 : 0; // the arrow moves its way
  for (var i = 0; i < 3; i++) for (var x = 2 - i; x <= 2 + i; x++) setPixel(54 + x, y + hop + (up ? 1 + i : 3 - i), up ? "#22C55E" : "#EF4444");
}

function draw(p) {
  row(2, "BTC", p && p.bitcoin, "#F7931A");
  row(9, "ETH", p && p.ethereum, "#A5B4FC");
}
function render() { load(); draw(prices); }
function preview() { draw({ bitcoin: { usd: 48283, usd_24h_change: 0.2 }, ethereum: { usd: 1548, usd_24h_change: -1 } }); }
