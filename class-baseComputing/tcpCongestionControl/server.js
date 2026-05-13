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
  cors: {
    origin: "*"
  }
});

const simulator = createCongestionSimulator({
  onUpdate: (snapshot) => io.emit("simulation:update", snapshot),
  onEvent: (event) => io.emit("simulation:event", event)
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
  simulator.addViewer(socket.id);
  socket.emit("simulation:update", simulator.snapshot());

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
