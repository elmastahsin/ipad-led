// Shared by the extension and the iPad page. One code gives the ntfy.sh topics, one each for the music, the
// agent and the meetings, and the AES key. The topics don't reveal the key.
var LedCrypto = (function () {
  var ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 letters, so 20 of them are 100 random bits

  function digest(text) { return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); }

  return {
    newCode: function () {
      return Array.from(crypto.getRandomValues(new Uint8Array(20)), function (b) { return ALPHABET[b & 31]; }).join("");
    },
    // The code without spaces and dashes, or null when it can't be one.
    clean: function (text) {
      var code = text.toUpperCase().replace(/[\s-]/g, "");
      return code.length === 20 && code.split("").every(function (c) { return ALPHABET.indexOf(c) >= 0; }) ? code : null;
    },
    open: async function (code) {
      async function url(name) {
        var bytes = new Uint8Array(await digest(name + ":" + code));
        return "https://ntfy.sh/" + Array.from(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("").slice(0, 40);
      }
      var key = await crypto.subtle.importKey("raw", await digest("key:" + code), "AES-GCM", false, ["encrypt", "decrypt"]);
      return { url: await url("topic"), agentUrl: await url("agent"), meetingUrl: await url("meeting"), key: key };
    },
    seal: async function (key, value) {
      var iv = crypto.getRandomValues(new Uint8Array(12));
      // Padded with spaces to one size, so that the length says nothing about the title.
      var text = new TextEncoder().encode(JSON.stringify(value)), plain = new Uint8Array(Math.max(1024, text.length)).fill(32);
      plain.set(text);
      var sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plain));
      return btoa(String.fromCharCode.apply(null, iv) + String.fromCharCode.apply(null, sealed));
    },
    unseal: async function (key, text) {
      var bytes = Uint8Array.from(atob(text), function (c) { return c.charCodeAt(0); });
      var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
      return JSON.parse(new TextDecoder().decode(plain));
    }
  };
})();
