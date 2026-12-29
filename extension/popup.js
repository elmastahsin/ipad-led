chrome.storage.local.get(["code", "status"]).then(({ code, status }) => {
  const shown = code.match(/.{4}/g).join("-");
  document.getElementById("code").textContent = shown;
  document.getElementById("status").textContent = status || "Henüz bir şey gönderilmedi.";
  document.getElementById("copy").onclick = (e) => navigator.clipboard.writeText(shown).then(() => { e.target.textContent = "Kopyalandı"; });
});

const said = document.getElementById("calendar-status"), field = document.getElementById("calendar");
chrome.storage.local.get(["calendar", "calendarStatus"]).then(({ calendar, calendarStatus }) => {
  field.value = calendar || "";
  if (calendar) said.textContent = calendarStatus || "";
});
document.getElementById("form").onsubmit = async (e) => {
  e.preventDefault();
  const url = field.value.trim();
  if (url && !LedCalendar.valid(url)) return said.textContent = "Bu, Google Takvim'in gizli iCal adresi değil. .ics ile bitmeli.";
  await chrome.storage.local.set({ calendar: url, calendarStatus: "" });
  said.textContent = "Okunuyor…";
  await chrome.runtime.sendMessage({ calendar: true });
  said.textContent = url ? (await chrome.storage.local.get("calendarStatus")).calendarStatus : "Takvim kapatıldı.";
};
