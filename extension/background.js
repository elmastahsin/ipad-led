importScripts("crypto.js", "calendar.js");

async function code() {
  let { code } = await chrome.storage.local.get("code");
  if (!code) await chrome.storage.local.set({ code: (code = LedCrypto.newCode()) });
  return code;
}
chrome.runtime.onInstalled.addListener(code);

const DAILY = 95; // ntfy.sh allows 250 messages a day, of which the Claude Code hook may use 150

const PAUSE = 10 * 60000; // ntfy.sh blocks a household that keeps knocking after a refusal

// Returns whether it was sent.
async function publish(to, value) {
  const day = new Date().toDateString(), { used, refusedAt } = await chrome.storage.local.get(["used", "refusedAt"]), count = used?.day === day ? used.count : 0;
  if (count >= DAILY) { await chrome.storage.local.set({ status: "Bugünkü " + DAILY + " mesaj doldu, yarın devam eder." }); return false; }
  if (Date.now() - (refusedAt ?? 0) < PAUSE) return false;
  await chrome.storage.local.set({ used: { day, count: count + 1 } });
  let status, sent = false;
  try {
    const channel = await LedCrypto.open(await code());
    const answer = await fetch(channel[to], { method: "POST", body: await LedCrypto.seal(channel.key, { at: Date.now(), ...value }), signal: AbortSignal.timeout(15000) });
    sent = answer.ok;
    status = sent ? "Son gönderim: " + new Date().toLocaleTimeString("tr") : "ntfy.sh kabul etmedi (" + answer.status + "), 10 dakika sonra yeniden denenir.";
  } catch (e) {
    status = "ntfy.sh'ye ulaşılamadı, 10 dakika sonra yeniden denenir.";
  }
  await chrome.storage.local.set({ status, refusedAt: sent ? 0 : Date.now() });
  return sent;
}

// The next meetings, only their times. Sent when they change, and again before ntfy.sh forgets them after 12 hours.
async function checkCalendar() {
  const { calendar, meetings } = await chrome.storage.local.get(["calendar", "meetings"]);
  if (!calendar && !meetings?.list.length) return;
  let list = [];
  if (calendar) {
    try {
      const answer = await fetch(calendar, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(20000) });
      if (!answer.ok) throw new Error(answer.status === 404 ? "adres geçersiz" : "Google yanıtı " + answer.status);
      list = LedCalendar.starts(await answer.text(), Date.now() - 5 * 60000, Date.now() + 24 * 3600000).slice(0, 8);
      await chrome.storage.local.set({ calendarStatus: list.length ? "Sıradaki: " + new Date(list[0]).toLocaleString("tr", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "24 saat içinde toplantı yok." });
    } catch (e) {
      return chrome.storage.local.set({ calendarStatus: "Takvim okunamadı: " + e.message });
    }
  }
  if (meetings && JSON.stringify(meetings.list) === JSON.stringify(list) && Date.now() - meetings.at < 10 * 3600000) return;
  if (await publish("meetingUrl", { meetings: list })) await chrome.storage.local.set({ meetings: { list, at: Date.now() } });
}
chrome.alarms.onAlarm.addListener(checkCalendar);
chrome.alarms.create("calendar", { delayInMinutes: 0.5, periodInMinutes: 10 });

// One after another, so that a "stopped" can't overtake the song before it.
let queue = Promise.resolve();
function report(tabId, track) {
  queue = queue.then(async () => {
    const { playing } = await chrome.storage.session.get("playing");
    if (!track && playing !== tabId) return; // another tab took over
    await chrome.storage.session.set({ playing: track ? tabId : null });
    await publish("url", track ?? {});
  }).catch(console.error);
  return queue;
}

chrome.runtime.onMessage.addListener((track, sender, done) => {
  if (track?.calendar) { // the popup saved another calendar
    checkCalendar().then(done);
    return true;
  }
  if (!sender.tab) return;
  report(sender.tab.id, track).then(done);
  return true; // keeps the worker alive until it is sent
});
chrome.tabs.onRemoved.addListener((tabId) => { report(tabId, null); });
