importScripts("crypto.js");

async function code() {
  let { code } = await chrome.storage.local.get("code");
  if (!code) await chrome.storage.local.set({ code: (code = LedCrypto.newCode()) });
  return code;
}
chrome.runtime.onInstalled.addListener(code);

const DAILY = 95; // ntfy.sh allows 250 messages a day, of which the Claude Code hook may use 150

async function publish(track) {
  const day = new Date().toDateString(), { used } = await chrome.storage.local.get("used"), count = used?.day === day ? used.count : 0;
  if (count >= DAILY) return chrome.storage.local.set({ status: "Bugünkü " + DAILY + " mesaj doldu, yarın devam eder." });
  await chrome.storage.local.set({ used: { day, count: count + 1 } });
  let status;
  try {
    const channel = await LedCrypto.open(await code());
    const answer = await fetch(channel.url, { method: "POST", body: await LedCrypto.seal(channel.key, { at: Date.now(), ...track }) });
    status = answer.ok ? "Son gönderim: " + new Date().toLocaleTimeString("tr") : answer.status === 429 ? "Günlük ntfy.sh sınırı doldu." : "ntfy.sh hatası: " + answer.status;
  } catch (e) {
    status = "Gönderilemedi: " + e.message;
  }
  await chrome.storage.local.set({ status });
}

// One after another, so that a "stopped" can't overtake the song before it.
let queue = Promise.resolve();
function report(tabId, track) {
  queue = queue.then(async () => {
    const { playing } = await chrome.storage.session.get("playing");
    if (!track && playing !== tabId) return; // another tab took over
    await chrome.storage.session.set({ playing: track ? tabId : null });
    await publish(track);
  }).catch(console.error);
  return queue;
}

chrome.runtime.onMessage.addListener((track, sender, done) => {
  if (!sender.tab) return;
  report(sender.tab.id, track).then(done);
  return true; // keeps the worker alive until it is sent
});
chrome.tabs.onRemoved.addListener((tabId) => { report(tabId, null); });
