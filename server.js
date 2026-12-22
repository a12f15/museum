import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const rooms = new Map();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeCode() : code;
}

function send(ws, payload) {
  if (ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function broadcast(room, payload, except) {
  for (const player of room.players.values()) {
    if (player.ws !== except) send(player.ws, payload);
  }
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    role: player.role,
    x: player.x,
    z: player.z,
    rot: player.rot,
    pose: player.pose,
    moving: player.moving,
  };
}

function roomSnapshot(room) {
  return {
    code: room.code,
    frames: room.frames,
    players: [...room.players.values()].map(publicPlayer),
  };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
  const abs = path.join(__dirname, filePath);
  if (!abs.startsWith(__dirname)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(abs, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(abs)] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  ws.playerId = Math.random().toString(36).slice(2, 10);
  ws.roomCode = null;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === "create") {
      const code = makeCode();
      const role = msg.role === "boy" ? "boy" : "girl";
      const name = String(msg.name || "").trim().slice(0, 16);
      if (!name) {
        send(ws, { type: "error", message: "Enter your name first." });
        return;
      }
      const room = {
        code,
        frames: Array.isArray(msg.frames) ? msg.frames : [],
        players: new Map(),
      };
      const player = {
        id: ws.playerId,
        ws,
        name,
        role,
        x: role === "girl" ? -0.9 : 0.9,
        z: 2.4,
        rot: Math.PI,
        pose: "idle",
        moving: false,
      };
      room.players.set(player.id, player);
      rooms.set(code, room);
      ws.roomCode = code;
      send(ws, { type: "welcome", you: publicPlayer(player), room: roomSnapshot(room) });
      return;
    }

    if (msg.type === "join") {
      const code = String(msg.code || "").toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: "error", message: "That room code was not found." });
        return;
      }
      if (room.players.size >= 2) {
        send(ws, { type: "error", message: "That room already has two people." });
        return;
      }
      const name = String(msg.name || "").trim().slice(0, 16);
      if (!name) {
        send(ws, { type: "error", message: "Enter your name first." });
        return;
      }
      const taken = [...room.players.values()][0];
      const role = taken.role === "girl" ? "boy" : "girl";
      const player = {
        id: ws.playerId,
        ws,
        name,
        role,
        x: role === "girl" ? -0.9 : 0.9,
        z: 2.4,
        rot: Math.PI,
        pose: "idle",
        moving: false,
      };
      room.players.set(player.id, player);
      ws.roomCode = code;
      send(ws, { type: "welcome", you: publicPlayer(player), room: roomSnapshot(room) });
      broadcast(room, { type: "partner-joined", player: publicPlayer(player) }, ws);
      return;
    }

    const room = rooms.get(ws.roomCode);
    if (!room) return;
    const player = room.players.get(ws.playerId);
    if (!player) return;

    if (msg.type === "state") {
      player.x = Number.isFinite(Number(msg.x)) ? Number(msg.x) : player.x;
      player.z = Number.isFinite(Number(msg.z)) ? Number(msg.z) : player.z;
      player.rot = Number.isFinite(Number(msg.rot)) ? Number(msg.rot) : player.rot;
      player.moving = Boolean(msg.moving);
      player.pose = String(msg.pose || "idle");
      broadcast(room, { type: "state", player: publicPlayer(player) }, ws);
      return;
    }

    if (msg.type === "pose") {
      player.pose = String(msg.pose || "idle");
      broadcast(room, { type: "pose", id: player.id, pose: player.pose }, ws);
      if (msg.pair) {
        for (const other of room.players.values()) {
          if (other.id !== player.id) {
            other.pose = player.pose;
            send(other.ws, { type: "pose", id: other.id, pose: other.pose });
          }
        }
      }
      return;
    }

    if (msg.type === "frame") {
      const id = Number(msg.id);
      if (!room.frames[id]) room.frames[id] = { caption: "", photo: null };
      if (typeof msg.caption === "string") room.frames[id].caption = msg.caption.slice(0, 40);
      if (msg.photo === null || typeof msg.photo === "string") room.frames[id].photo = msg.photo;
      broadcast(room, { type: "frame", id, frame: room.frames[id] }, ws);
    }
  });

  ws.on("close", () => {
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    room.players.delete(ws.playerId);
    broadcast(room, { type: "partner-left" });
    if (room.players.size === 0) rooms.delete(room.code);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Museum Date is running at http://localhost:${PORT}`);
});
