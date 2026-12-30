/** Avsändare och ämnen som kan innehålla avtal. Annan post läses aldrig. */
export const SENDERS = [
  "eon.se", "addrecord.se", "scrive.com", "fortum.com", "bixia.se", "molndalenergi.se", "skekraft.se", "dalakraft.se", "vattenfall.com", "vattenfall.se", "tibber.com", "greenely.se", "godel.se",
  "gotaenergi.se", "telgeenergi.se", "jamtkraft.se", "comviq.se", "hallon.se", "telia.se", "tele2.se", "telenor.se", "tre.se", "vimla.se", "fello.se", "chilimobil.se", "refunder.se",
];
export const QUERY = `{from:(${SENDERS.join(" OR ")}) subject:(elavtal OR avtalssammanfattning OR "val av elleverantör") subject:("Bekräftelse" "Energi")} -in:spam`;

export const MANIFEST = JSON.stringify({
  timeZone: "Europe/Stockholm", exceptionLogging: "STACKDRIVER", runtimeVersion: "V8",
  dependencies: { enabledAdvancedServices: [{ userSymbol: "Gmail", version: "v1", serviceId: "gmail" }] },
  oauthScopes: [
    "https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/script.external_request", "https://www.googleapis.com/auth/script.send_mail",
    "https://www.googleapis.com/auth/script.scriptapp", "https://www.googleapis.com/auth/script.storage", "https://www.googleapis.com/auth/userinfo.email",
  ],
}, null, 2);

/** Körs i ditt eget Google-konto. Skriptet kan bara läsa post och skicka mejl till dig. */
export const appsScript = (url: string, key: string) => `// Avtalsagenten: läser avtal i din Gmail en gång om dagen.
var URL_ = ${JSON.stringify(url)};
var KEY = ${JSON.stringify(key)};
var QUERY = ${JSON.stringify(QUERY)};

// Kör den här en gång. Sedan sköter den sig själv.
function start() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("hamta").timeBased().everyDays(1).atHour(6).create();
  hamta();
}

function hamta() {
  var props = PropertiesService.getScriptProperties();
  var age = props.getProperty("klar") ? "newer_than:21d " : "newer_than:3y ";
  var ids = [], page;
  do {
    var r = Gmail.Users.Messages.list("me", { q: age + QUERY, maxResults: 100, pageToken: page });
    (r.messages || []).forEach(function (m) { ids.push(m.id); });
    page = r.nextPageToken;
  } while (page && ids.length < 1000);
  var need = [];
  for (var i = 0; i < ids.length; i += 200) need = need.concat(send({ check: ids.slice(i, i + 200) }).need);
  need.reverse();
  var batch = [], size = 0;
  need.forEach(function (id) {
    var m = read(id), s = JSON.stringify(m).length;
    if (batch.length && (size + s > 3500000 || batch.length >= 10)) { send({ messages: batch }); batch = []; size = 0; }
    batch.push(m); size += s;
  });
  if (batch.length) send({ messages: batch });
  props.setProperty("klar", "1");
  var news = send({ news: true }).mail;
  if (news) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), news.subject, news.text);
    send({ sent: true });
  }
}

function read(id) {
  var m = Gmail.Users.Messages.get("me", id, { format: "full" });
  var head = {}, plain = "", html = "", files = [], room = 2500000;
  m.payload.headers.forEach(function (h) { head[h.name.toLowerCase()] = h.value; });
  (function walk(p) {
    var body = p.body || {};
    if (p.filename && /\\.pdf$/i.test(p.filename) && !/villkor|prislist/i.test(p.filename) || p.filename && /sammanfattning/i.test(p.filename)) {
      if (body.attachmentId && body.size < room && files.length < 10) {
        room -= body.size;
        files.push({ name: p.filename, data: base64(Gmail.Users.Messages.Attachments.get("me", id, body.attachmentId).data) });
      }
    } else if (body.data && p.mimeType === "text/plain") plain += text(body.data);
    else if (body.data && p.mimeType === "text/html") html += text(body.data);
    (p.parts || []).forEach(walk);
  })(m.payload);
  return { id: id, from: head.from || "", subject: head.subject || "", date: new Date(Number(m.internalDate)).toISOString(), text: plain.slice(0, 60000), html: html.slice(0, 200000), files: files };
}
function base64(d) { return typeof d === "string" ? d.replace(/-/g, "+").replace(/_/g, "/") : Utilities.base64Encode(d); }
function text(d) { return Utilities.newBlob(typeof d === "string" ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString("UTF-8"); }
function send(body) {
  var r = UrlFetchApp.fetch(URL_, { method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + KEY }, payload: JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Avtalsagenten svarade " + r.getResponseCode() + ": " + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
`;
