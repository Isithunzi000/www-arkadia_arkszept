import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { appendCommand } from "../lib/tap.mjs";

const IAC = 255, SB = 250, SE = 240, GMCP = 201, DO = 253, WONT = 254;
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript",
  ".css": "text/css", ".png": "image/png", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json",
  ".mp3": "audio/mpeg", ".woff": "font/woff", ".woff2": "font/woff2",
  ".ttf": "font/ttf", ".eot": "application/vnd.ms-fontobject",
  ".wasm": "application/wasm",
};
const PLAYERS = [
  { name: "AdamTestowy", dative: "adamowi", genitive: "adama" },
  { name: "BartekTestowy", dative: "bartkowi", genitive: "bartka" },
  { name: "CelinaTestowa", dative: "celinie", genitive: "celiny" },
];

export function decodeFrame(value) {
  return Buffer.from(value, "base64").toString("latin1");
}

export function encodeFrame(value) {
  return Buffer.from(value, "latin1").toString("base64");
}

export function gmcp(pkg, json) {
  const body = json === undefined
    ? String.fromCharCode(GMCP) + pkg
    : String.fromCharCode(GMCP) + pkg + " " + JSON.stringify(json);
  return String.fromCharCode(IAC, SB) + body + String.fromCharCode(IAC, SE);
}

export function parseIncoming(raw) {
  const result = { gmcp: [], text: "" };
  let index = 0;
  while (index < raw.length) {
    if (raw.charCodeAt(index) === IAC && raw.charCodeAt(index + 1) === SB &&
        raw.charCodeAt(index + 2) === GMCP) {
      let end = index + 3;
      let body = "";
      while (end < raw.length && !(raw.charCodeAt(end) === IAC && raw.charCodeAt(end + 1) === SE)) {
        body += raw[end++];
      }
      if (end >= raw.length) throw new Error("Niekompletna ramka GMCP");
      const separator = body.indexOf(" ");
      const pkg = separator > 0 ? body.slice(0, separator) : body;
      let json = null;
      if (separator > 0) json = JSON.parse(body.slice(separator + 1));
      result.gmcp.push({ pkg, json });
      index = end + 2;
    } else if (raw.charCodeAt(index) === IAC && raw.charCodeAt(index + 1) === DO) {
      result.gmcp.push({ pkg: "__do__", opt: raw.charCodeAt(index + 2) });
      index += 3;
    } else {
      result.text += raw[index++];
    }
  }
  return result;
}

function option(args, name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

export function startHub({ host, port, mirror, cert, key, tap }) {
  const sessions = new Map();
  const flags = new Map();
  const aliases = new Map();
  for (const player of PLAYERS) {
    for (const value of [player.name, player.dative, player.genitive]) {
      aliases.set(value.toLowerCase(), player.name);
    }
  }
  let sequence = 0;
  const sendRaw = (ws, raw) => ws.send(encodeFrame(raw));
  const sendGmcp = (ws, pkg, json) => sendRaw(ws, gmcp(pkg, json));
  const comm = (ws, text) => sendGmcp(ws, "gmcp_msgs", {
    type: "comm", text: Buffer.from(text, "latin1").toString("base64"),
  });
  const resolveTarget = (token) => {
    const normalized = String(token || "").toLowerCase();
    if (aliases.has(normalized)) return aliases.get(normalized);
    for (const session of sessions.values()) {
      if (session.name.toLowerCase() === normalized) return session.name;
    }
    return null;
  };
  const findWs = (name) => {
    let found = null;
    for (const [ws, session] of sessions) if (session.name === name) found = ws;
    return found;
  };
  const broadcastRoster = () => {
    const named = [...sessions.values()].filter((session) => !session.name.startsWith("anon"));
    for (const [ws, session] of sessions) {
      if (session.name.startsWith("anon")) continue;
      const data = {};
      named.forEach((entry, index) => { data[String(index + 1)] = { desc: entry.name, team: true }; });
      sendGmcp(ws, "objects.nums", named.map((_, index) => index + 1));
      sendGmcp(ws, "objects.data", data);
    }
  };
  const handleGmcp = (ws, message) => {
    const session = sessions.get(ws);
    if (message.pkg === "__do__") {
      sendRaw(ws, String.fromCharCode(IAC, WONT, message.opt));
      return;
    }
    if (message.pkg === "core.ping") {
      sendGmcp(ws, "core.pong", {});
      return;
    }
    const before = session.name;
    if (message.pkg === "char.login") {
      session.name = message.json?.name || session.name;
      session.state = "game";
      sendGmcp(ws, "char.login", { status: "success" });
      sendGmcp(ws, "char.info", { name: session.name, wizard: false });
    } else if (message.pkg === "client.conf.get") {
      sendGmcp(ws, "client.conf.get", { status: "success", data: {} });
    } else if (message.pkg === "client.conf.list") {
      sendGmcp(ws, "client.conf.list", { status: "success", files: [] });
    }
    if (session.name !== before && !session.name.startsWith("anon")) broadcastRoster();
  };
  const handleText = (ws, text) => {
    const session = sessions.get(ws);
    const command = text.replace(/\r?\n$/, "");
    if (!command) return;
    appendCommand(tap, session.name, command);
    const character = command.match(/^hubctl\s+char\s+(\S+)$/i);
    if (character) {
      const target = resolveTarget(character[1]);
      const occupied = target && findWs(target);
      if (!target || (occupied && occupied !== ws)) {
        comm(ws, "hubctl: odrzucono\n");
        return;
      }
      session.name = target;
      sendGmcp(ws, "char.info", { name: target, wizard: false });
      broadcastRoster();
      comm(ws, "Ok.\n");
      return;
    }
    const control = command.match(/^hubctl\s+flag\s+(\S+)\s+(\S+)\s+(on|off)$/i);
    if (control) {
      const target = resolveTarget(control[1]);
      const key = { noecho: "noEcho", euforia: "telepathyOff", offline: "telepathyOffline", szeptblok: "failWhisper" }[control[2].toLowerCase()];
      if (!target || !key) { comm(ws, "hubctl: odrzucono\n"); return; }
      const current = flags.get(target) || {};
      current[key] = control[3].toLowerCase() === "on";
      flags.set(target, current);
      comm(ws, "Ok.\n");
      return;
    }
    const telepathy = command.match(/^pomysl(?:\s+do)?\s+(\S+)\s+([\s\S]+)$/i);
    if (telepathy) {
      const [, token, body] = telepathy;
      const target = resolveTarget(token);
      const targetWs = target && findWs(target);
      const targetFlags = flags.get(target) || {};
      if (!targetWs || targetFlags.telepathyOffline) {
        comm(ws, "Wydaje sie, ze nikt cie nie uslyszal.\n");
      } else if (targetFlags.telepathyOff) {
        comm(ws, "Pomysl sobie [co] ?\n");
      } else {
        comm(targetWs, `W twoim umysle rozbrzmiewa glos ${session.name}: ${body}\n`);
        if (!targetFlags.noEcho) comm(ws, `Myslisz do ${token}: ${body}.\n`);
      }
      return;
    }
    const whisper = command.match(/^(?:szepnij|szept)\s+(\S+)\s+([\s\S]+)$/i);
    if (whisper) {
      const [, token, body] = whisper;
      const target = resolveTarget(token);
      const targetWs = target && findWs(target);
      if (!targetWs) { comm(ws, "Nie widzisz takiej postaci.\n"); return; }
      if ((flags.get(target) || {}).failWhisper) { comm(ws, "Szepnij komu co?\n"); return; }
      comm(targetWs, `${session.name} szepcze do ciebie: ${body}\n`);
      if (!(flags.get(target) || {}).noEcho) comm(ws, `Szepczesz do ${token}: ${body}\n`);
      return;
    }
    sendGmcp(ws, "gmcp_msgs", {
      type: "main", text: Buffer.from(`>${command}\n`, "latin1").toString("base64"),
    });
  };
  const server = https.createServer({ cert: fs.readFileSync(cert), key: fs.readFileSync(key) }, (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, "https://local").pathname); }
    catch { res.writeHead(400); res.end(); return; }
    if (pathname === "/") pathname = "/index.html";
    const relative = pathname.slice(1);
    const target = path.resolve(mirror, relative);
    if (!target.startsWith(path.resolve(mirror) + path.sep)) {
      res.writeHead(403); res.end(); return;
    }
    fs.readFile(target, (error, data) => {
      if (error) { res.writeHead(404); res.end("404"); return; }
      res.writeHead(200, { "Content-Type": MIME[path.extname(target)] || "application/octet-stream" });
      res.end(req.method === "HEAD" ? undefined : data);
    });
  });
  const wss = new WebSocketServer({ server, path: "/wss" });
  wss.on("connection", (ws) => {
    sequence += 1;
    sessions.set(ws, { name: `anon${sequence}`, state: "connected" });
    sendGmcp(ws, "client.connect", {});
    ws.on("message", (data) => {
      try {
        const { gmcp: messages, text } = parseIncoming(decodeFrame(data.toString()));
        for (const message of messages) handleGmcp(ws, message);
        if (text.trim()) handleText(ws, text);
      } catch (error) {
        console.error("Odrzucono ramke klienta:", error.message);
      }
    });
    ws.on("close", () => {
      const named = !sessions.get(ws)?.name.startsWith("anon");
      sessions.delete(ws);
      if (named) broadcastRoster();
    });
  });
  server.listen(port, host, () => console.log(`hub OK ${host}:${port}`));
  const close = () => new Promise((resolve) => {
    for (const client of wss.clients) client.terminate();
    wss.close();
    server.close(() => resolve());
  });
  return { server, wss, sessions, close };
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const args = process.argv.slice(2);
  const options = {
    host: option(args, "--host", "127.0.0.1"),
    port: Number(option(args, "--port", "443")),
    mirror: option(args, "--mirror"),
    cert: option(args, "--cert"),
    key: option(args, "--key"),
    tap: option(args, "--tap"),
  };
  if (!options.mirror || !options.cert || !options.key || !options.tap) {
    console.error("Wymagane: --mirror --cert --key --tap");
    process.exit(2);
  }
  const hub = startHub(options);
  hub.server.on("error", (error) => { console.error(error.message); process.exit(1); });
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await hub.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
