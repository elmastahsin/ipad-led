// Reads the start times of the coming events from a calendar in iCalendar format. Only the times leave this file.
var LedCalendar = (function () {
  const DAY = 86400000, WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

  // A wall clock time in a time zone as a moment. "UTC" days are used as plain calendar days everywhere below.
  function moment(wall, zone) {
    if (zone === "UTC") return wall;
    const format = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    const shown = (at) => { const p = {}; format.formatToParts(at).forEach((x) => { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
    let at = wall;
    for (let i = 0; i < 2; i++) at += wall - shown(at);
    return at;
  }

  function time(value, params) {
    const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/.exec(value);
    if (!m) return null; // a whole day
    let zone = m[7] ? "UTC" : params.TZID || Intl.DateTimeFormat().resolvedOptions().timeZone;
    try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; }
    const wall = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return { wall, zone, at: moment(wall, zone) };
  }

  function events(text) {
    const list = [];
    let event = null, name = "";
    for (const line of text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
      const m = /^([A-Z-]+)((?:;[^:;=]+=(?:"[^"]*"|[^:;]*))*):(.*)$/.exec(line);
      if (!m) continue;
      const params = Object.fromEntries((m[2].match(/[^;=]+=(?:"[^"]*"|[^;]*)/g) || []).map((p) => { const at = p.indexOf("="); return [p.slice(0, at), p.slice(at + 1).replace(/^"|"$/g, "")]; }));
      const key = m[1], value = m[3];
      if (key === "X-WR-CALNAME") name = value.toLowerCase();
      else if (key === "BEGIN" && value === "VEVENT") event = { except: [], declined: false };
      else if (key === "END" && value === "VEVENT") { list.push(event); event = null; }
      else if (!event) continue;
      else if (key === "DTSTART") event.start = time(value, params);
      else if (key === "UID") event.uid = value;
      else if (key === "RRULE") event.rule = Object.fromEntries(value.split(";").map((p) => p.split("=")));
      else if (key === "EXDATE") value.split(",").forEach((v) => { const t = time(v, params); if (t) event.except.push(t.at); });
      else if (key === "RECURRENCE-ID") event.instead = time(value, params);
      else if (key === "STATUS") event.off = value === "CANCELLED";
      else if (key === "TRANSP") event.free = value === "TRANSPARENT";
      // A Google calendar is called after its owner's address.
      else if (key === "ATTENDEE" && params.PARTSTAT === "DECLINED" && name && value.toLowerCase() === "mailto:" + name) event.declined = true;
    }
    return list;
  }

  // Does the rule have an occurrence on this day? Both days are midnights.
  function occurs(rule, day, first) {
    const d = new Date(day), f = new Date(first), every = +(rule.INTERVAL || 1), date = d.getUTCDate(), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    const by = rule.BYDAY && rule.BYDAY.split(",").map((x) => ({ nth: parseInt(x, 10) || 0, day: WEEKDAYS.indexOf(x.slice(-2)) }));
    const weekday = !by || by.some((x) => x.day === d.getUTCDay() && (!x.nth || x.nth === (x.nth > 0 ? Math.ceil(date / 7) : -Math.ceil((last - date + 1) / 7))));
    const months = (d.getUTCFullYear() - f.getUTCFullYear()) * 12 + d.getUTCMonth() - f.getUTCMonth();
    const inMonth = rule.BYMONTHDAY ? rule.BYMONTHDAY.split(",").some((x) => (+x > 0 ? +x : last + 1 + +x) === date) && weekday : by ? weekday : date === f.getUTCDate();
    if (rule.BYMONTH && !rule.BYMONTH.split(",").includes(String(d.getUTCMonth() + 1))) return false;
    if (rule.FREQ === "DAILY") return (day - first) / DAY % every === 0 && weekday;
    if (rule.FREQ === "WEEKLY") {
      const from = WEEKDAYS.indexOf(rule.WKST || "MO"), monday = (x) => x - (new Date(x).getUTCDay() - from + 7) % 7 * DAY;
      return (monday(day) - monday(first)) / DAY / 7 % every === 0 && (by ? weekday : d.getUTCDay() === f.getUTCDay());
    }
    if (rule.FREQ === "MONTHLY") return months % every === 0 && inMonth;
    if (rule.FREQ === "YEARLY") return months % 12 === 0 && months / 12 % every === 0 && inMonth || Boolean(rule.BYMONTH) && (d.getUTCFullYear() - f.getUTCFullYear()) % every === 0 && inMonth;
    return false;
  }

  /** The starts of all events between two moments, in order. Whole days, declined, cancelled and "free" events don't count. */
  function starts(text, from, to) {
    const all = events(text).filter((e) => e.start), moved = {}, found = new Set();
    all.filter((e) => e.instead).forEach((e) => { (moved[e.uid] = moved[e.uid] || new Set()).add(e.instead.at); });
    for (const e of all) {
      if (e.off || e.free || e.declined) continue;
      const add = (at) => { if (at >= from && at <= to) found.add(at); };
      // shortcut: BYSETPOS counts only the first event, add it when an Outlook-made series is missed
      if (!e.rule || e.instead || e.rule.BYSETPOS) { add(e.start.at); continue; }
      const { wall, zone } = e.start, first = Math.floor(wall / DAY) * DAY, until = e.rule.UNTIL ? time(e.rule.UNTIL, {})?.at ?? Date.parse(e.rule.UNTIL.replace(/^(\d{4})(\d\d)(\d\d).*/, "$1-$2-$3")) + DAY : Infinity;
      let left = +(e.rule.COUNT || Infinity);
      // Without a count the days long past don't matter.
      for (let day = left < Infinity ? first : Math.max(first, Math.floor(from / DAY) * DAY - 2 * DAY); day <= to + DAY && left > 0; day += DAY) {
        if (!occurs(e.rule, day, first)) continue;
        const at = moment(day + wall - first, zone);
        if (at > until) break;
        left--;
        if (!e.except.includes(at) && !moved[e.uid]?.has(at)) add(at);
      }
    }
    return [...found].sort((a, b) => a - b);
  }

  return { starts, valid: (url) => /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s?#]+\.ics$/.test(url) };
})();
