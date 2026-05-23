const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { createCongestionSimulator } = require("./src/congestionSimulator");

const PORT = Number(process.env.PORT || 13245);
const ADMIN_CODE = process.env.ADMIN_CODE || "JavaScript515114";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  transports: ["websocket"],
  perMessageDeflate: {
    threshold: 512
  },
  cors: {
    origin: "*"
  }
});

const ADMIN_UPDATE_INTERVAL = Number(process.env.ADMIN_UPDATE_INTERVAL || 300);
const AUDIENCE_UPDATE_INTERVAL = Number(process.env.AUDIENCE_UPDATE_INTERVAL || 800);
const UPDATE_INTERVAL_MULTIPLIERS = {
  high: { admin: 0.75, audience: 0.75 },
  smooth: { admin: 1, audience: 1 },
  low: { admin: 2.75, audience: 2.5 }
};

let latestSnapshot = null;
let adminUpdateTimer = null;
let audienceUpdateTimer = null;

function audienceSnapshot(snapshot) {
  return {
    startedAt: snapshot.startedAt,
    paused: snapshot.paused,
    activeViewers: snapshot.activeViewers,
    queueDepth: snapshot.queueDepth,
    queueCapacity: snapshot.queueCapacity,
    linkCapacity: snapshot.linkCapacity,
    propagationDelay: snapshot.propagationDelay
  };
}

function scheduleSnapshotBroadcast(snapshot) {
  latestSnapshot = snapshot;
  const multipliers = UPDATE_INTERVAL_MULTIPLIERS[snapshot.bandwidthMode] || UPDATE_INTERVAL_MULTIPLIERS.smooth;

  if (!adminUpdateTimer) {
    adminUpdateTimer = setTimeout(() => {
      adminUpdateTimer = null;
      if (latestSnapshot) io.to("admin").volatile.emit("simulation:update", latestSnapshot);
    }, Math.round(ADMIN_UPDATE_INTERVAL * multipliers.admin));
  }

  if (!audienceUpdateTimer) {
    audienceUpdateTimer = setTimeout(() => {
      audienceUpdateTimer = null;
      if (latestSnapshot) io.to("audience").volatile.emit("simulation:update", audienceSnapshot(latestSnapshot));
    }, Math.round(AUDIENCE_UPDATE_INTERVAL * multipliers.audience));
  }
}

function broadcastEvent(event) {
  io.to("admin").emit("simulation:event", event);

  if (event.viewerId) {
    io.to(event.viewerId).emit("simulation:event", event);
  }

  if (event.type === "reset") {
    io.to("audience").emit("simulation:event", event);
  }
}

function sendEcnSignal(signal) {
  if (signal.viewerId) {
    io.to(signal.viewerId).emit("ecn:signal", signal);
  }
}

const simulator = createCongestionSimulator({
  onUpdate: scheduleSnapshotBroadcast,
  onEvent: broadcastEvent,
  onEcnSignal: sendEcnSignal
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/admin.html", (_req, res) => {
  res.redirect(301, "/admin/");
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, port: PORT, running: true });
});

io.on("connection", (socket) => {
  socket.data.role = "audience";
  socket.join("audience");
  simulator.addViewer(socket.id);
  socket.emit("simulation:update", audienceSnapshot(simulator.snapshot()));

  socket.on("audience:hello", (profile = {}) => {
    simulator.setViewerName(socket.id, profile.name);
    socket.emit("viewer:ready", simulator.viewerStats(socket.id));
  });

  socket.on("request:send", (payload = {}, ack) => {
    const result = simulator.acceptRequest(socket.id, {
      label: String(payload.label || "").slice(0, 32),
      size: Math.max(1, Math.min(8, Number(payload.size || 1)))
    });

    if (typeof ack === "function") {
      ack(result);
    }
  });

  socket.on("admin:login", (code, ack) => {
    const ok = String(code || "") === ADMIN_CODE;
    socket.data.role = ok ? "admin" : "audience";
    if (ok) {
      socket.leave("audience");
      socket.join("admin");
      simulator.removeViewer(socket.id);
    } else {
      socket.leave("admin");
      socket.join("audience");
    }
    if (typeof ack === "function") {
      ack({ ok, snapshot: simulator.snapshot() });
    }
  });

  socket.on("admin:control", (action = {}) => {
    if (socket.data.role !== "admin") {
      socket.emit("admin:error", { message: "Unauthorized admin control." });
      return;
    }

    simulator.applyControl(action);
  });

  socket.on("reno:demo", (payload = {}) => {
    if (payload.type === "fast-retransmit") {
      simulator.simulateRenoFastRetransmit(socket.id);
    }
  });

  socket.on("disconnect", () => {
    simulator.removeViewer(socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`TCP Congestion Lab running at http://localhost:${PORT}`);
  console.log(`Admin screen: http://localhost:${PORT}/admin/`);
});
