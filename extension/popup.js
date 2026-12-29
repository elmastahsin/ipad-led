chrome.storage.local.get(["code", "status"]).then(({ code, status }) => {
  const shown = code.match(/.{4}/g).join("-");
  document.getElementById("code").textContent = shown;
  document.getElementById("status").textContent = status || "Henüz bir şey gönderilmedi.";
  document.getElementById("copy").onclick = (e) => navigator.clipboard.writeText(shown).then(() => { e.target.textContent = "Kopyalandı"; });
});
