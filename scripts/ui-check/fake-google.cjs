/* eslint-disable @typescript-eslint/no-require-imports -- loaded with node --require, CommonJS on purpose */
// UI check only (`--google`): answers the Google Calendar API from a local server inside `next start`, so the
// calendar screens can be drawn with calendars and events in their lists. Loaded with NODE_OPTIONS=--require
// (as frozen.cjs is). Every googleapis.com request goes to 127.0.0.1; nothing reaches Google, writes get a 200.
const http = require("node:http");
const https = require("node:https");
const HOSTS = new Set(["www.googleapis.com", "calendar-json.googleapis.com", "oauth2.googleapis.com", "content.googleapis.com"]);
// Events follow the run's clock: day 0 is today in the zone the run gives the app (APP_TIMEZONE, an Etc/GMT±N zone).
const zone = process.env.APP_TIMEZONE || "UTC";
const zm = zone.match(/^Etc\/GMT([+-])(\d+)$/);
const offH = zm ? (zm[1] === "+" ? -1 : 1) * Number(zm[2]) : 0; // Etc/GMT+5 is UTC-5
const offStr = `${offH < 0 ? "-" : "+"}${String(Math.abs(offH)).padStart(2, "0")}:00`;
const day = (d, t) => {
  const local = new Date(Date.now() + offH * 3600_000 + d * 86400_000);
  return `${local.toISOString().slice(0, 10)}T${t}:00${offStr}`;
};
const CALS = [
  { id: "robin@example.com", summary: "Robin Tester", backgroundColor: "#4986e7", primary: true, accessRole: "owner", selected: true },
  { id: "family@group.calendar.google.com", summary: "Family", backgroundColor: "#f691b2", accessRole: "writer", selected: true },
  { id: "work@group.calendar.google.com", summary: "Work", backgroundColor: "#ffad46", accessRole: "owner", selected: true },
  { id: "en.usa#holiday@group.v.calendar.google.com", summary: "Holidays in United States", backgroundColor: "#16a765", accessRole: "reader", selected: true },
];
const EVENTS = {
  "robin@example.com": [
    { id: "ev-dentist", summary: "Dentist", start: { dateTime: day(1, "14:00") }, end: { dateTime: day(1, "15:00") } },
    { id: "ev-haircut", summary: "Haircut", start: { dateTime: day(0, "11:00") }, end: { dateTime: day(0, "11:45") } },
  ],
  "family@group.calendar.google.com": [
    { id: "ev-dinner", summary: "Dinner with Sam", start: { dateTime: day(0, "18:30") }, end: { dateTime: day(0, "20:00") }, organizer: { self: false, email: "sam@example.com" } },
  ],
  "work@group.calendar.google.com": [
    { id: "ev-standup", summary: "Team call", start: { dateTime: day(0, "09:30") }, end: { dateTime: day(0, "10:00") } },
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
