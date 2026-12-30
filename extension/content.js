// Tells the background what this tab plays. Muted videos, such as the previews on the home page, don't count.
let sent = "null", sentEnd = 0, last = "null";

function current() {
  const video = [...document.querySelectorAll("video")].find((v) => !v.paused && !v.ended && !v.muted && v.volume > 0);
  if (!video) return null;
  const meta = navigator.mediaSession.metadata;
  return {
    title: (meta?.title || document.title.replace(/^\(\d+\) | - YouTube( Music)?$/g, "")).slice(0, 120),
    artist: (meta?.artist || "").slice(0, 60),
    app: location.hostname === "music.youtube.com" ? "ytmusic" : "youtube",
    end: Number.isFinite(video.duration) ? Date.now() + (video.duration - video.currentTime) * 1000 / video.playbackRate : null
  };
}

function tell(track) {
  sent = track ? track.title + "\n" + track.artist : "null";
  sentEnd = track?.end ?? 0;
  chrome.runtime.sendMessage(track).catch(() => {});
}

const timer = setInterval(() => {
  if (!chrome.runtime?.id) return clearInterval(timer); // the extension was updated or removed
  if (document.querySelector(".ad-showing")) return;
  const track = current(), now = track ? track.title + "\n" + track.artist : "null";
  // Two equal looks in a row, so that skipping through songs sends only the last one.
  const steady = now === last;
  last = now;
  if (!steady) return;
  if (now !== sent) tell(track);
  // Still playing after its announced end: on repeat, or a live stream that keeps growing. Sent once more, without an
  // end, because ntfy.sh allows only 250 messages a day.
  else if (track && sentEnd && Date.now() > sentEnd) tell({ ...track, end: null });
}, 2000);

addEventListener("pagehide", () => { if (sent !== "null") tell(null); });
