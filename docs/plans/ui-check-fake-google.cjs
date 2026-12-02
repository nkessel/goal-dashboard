// Mock-only: answers the Google Calendar API from a local server so a branch build can be drawn with
// calendars in its lists. Loaded with NODE_OPTIONS=--require in the mock's `next start`. Nothing leaves the box.
const http = require("node:http");
const https = require("node:https");
const HOSTS = new Set(["www.googleapis.com", "calendar-json.googleapis.com", "oauth2.googleapis.com", "content.googleapis.com"]);
const day = (d, t) => `2026-12-${String(d).padStart(2, "0")}T${t}:00-05:00`;
const CALS = [
  { id: "robin@example.com", summary: "Robin Tester", backgroundColor: "#4986e7", primary: true, accessRole: "owner", selected: true },
  { id: "family@group.calendar.google.com", summary: "Family", backgroundColor: "#f691b2", accessRole: "writer", selected: true },
  { id: "work@group.calendar.google.com", summary: "Work", backgroundColor: "#ffad46", accessRole: "owner", selected: true },
  { id: "en.usa#holiday@group.v.calendar.google.com", summary: "Holidays in United States", backgroundColor: "#16a765", accessRole: "reader", selected: true },
];
const EVENTS = {
  "robin@example.com": [
    { id: "ev-dentist", summary: "Dentist", start: { dateTime: day(3, "14:00") }, end: { dateTime: day(3, "15:00") } },
    { id: "ev-haircut", summary: "Haircut", start: { dateTime: day(2, "11:00") }, end: { dateTime: day(2, "11:45") } },
  ],
  "family@group.calendar.google.com": [
    { id: "ev-dinner", summary: "Dinner with Sam", start: { dateTime: day(2, "18:30") }, end: { dateTime: day(2, "20:00") }, organizer: { self: false, email: "sam@example.com" } },
  ],
  "work@group.calendar.google.com": [
    { id: "ev-standup", summary: "Team call", start: { dateTime: day(2, "09:30") }, end: { dateTime: day(2, "10:00") } },
  ],
  "en.usa#holiday@group.v.calendar.google.com": [],
};
let port = 0;
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  let body = {};
  const m = u.pathname.match(/\/calendar\/v3\/calendars\/([^/]+)\/events$/);
  if (/\/users\/me\/calendarList$/.test(u.pathname)) body = { items: CALS };
  else if (m && req.method === "GET") body = { items: EVENTS[decodeURIComponent(m[1])] ?? [] };
  else if (/freeBusy$/i.test(u.pathname)) body = { calendars: {} };
  else body = { id: `mock-${Math.abs(Math.floor(Math.random() * 1e9))}`, status: "confirmed" };
  req.resume();
  req.on("end", () => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
});
srv.listen(0, "127.0.0.1", () => { port = srv.address().port; });
srv.unref();
const orig = https.request;
https.request = function (...args) {
  let url = null, opts = {}, cb;
  if (typeof args[0] === "string" || args[0] instanceof URL) {
    url = new URL(String(args[0]));
    if (typeof args[1] === "function") cb = args[1];
    else { opts = args[1] || {}; cb = args[2]; }
  } else { opts = args[0] || {}; cb = args[1]; }
  const host = url ? url.hostname : String(opts.hostname || opts.host || "").replace(/:\d+$/, "");
  if (!HOSTS.has(host) || !port) return orig.apply(this, args);
  const path = url ? url.pathname + url.search : opts.path;
  const o = { ...opts, protocol: "http:", hostname: "127.0.0.1", host: "127.0.0.1", port, path, agent: false };
  delete o.servername;
  return http.request(o, cb);
};
