// The address is the same in every module that asks here, so that the browser can answer from its cache.
// Four coins, two at a time, in dollars with the 24-hour direction, from coingecko.com.
var prices = null;
var lastTry = 0;

function load() {
  if (Date.now() - lastTry < (prices ? 300000 : 60000)) return;
  lastTry = Date.now();
  try {
    var body = httpGet("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,ripple,pax-gold&vs_currencies=usd,eur,try&include_24hr_change=true");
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

var COINS = [["BTC", "bitcoin", "#F7931A"], ["ETH", "ethereum", "#A5B4FC"], ["SOL", "solana", "#2DD4BF"], ["XRP", "ripple", "#7DD3FC"]];
var STAY = 5000, ROLL = 500; // the box is shown for ten seconds, enough for both pairs

// The pairs roll by like a drum, each stopping for a while.
function draw(p, ms) {
  var pair = Math.floor(ms / STAY) % 2 * 2, rolled = Math.round(16 * Math.max(0, 1 - (STAY - ms % STAY) / ROLL));
  for (var i = 0; i < 4; i++) {
    var coin = COINS[(pair + i) % 4];
    row(2 + i % 2 * 7 + (i > 1 ? 16 : 0) - rolled, coin[0], p && p[coin[1]], coin[2]);
  }
}
function render() { load(); draw(prices, Date.now()); }
function preview() { draw({ bitcoin: { usd: 48283, usd_24h_change: 0.2 }, ethereum: { usd: 1548, usd_24h_change: -1 } }, 0); }
