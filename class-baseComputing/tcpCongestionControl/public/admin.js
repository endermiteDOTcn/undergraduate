const socket = io();

const loginView = document.querySelector("#loginView");
const adminView = document.querySelector("#adminView");
const loginForm = document.querySelector("#loginForm");
const adminCode = document.querySelector("#adminCode");
const pauseButton = document.querySelector("#pauseButton");
const resetButton = document.querySelector("#resetButton");
const presetSelect = document.querySelector("#presetSelect");
const algorithmSelect = document.querySelector("#algorithmSelect");

const metricViewers = document.querySelector("#metricViewers");
const metricQueue = document.querySelector("#metricQueue");
const metricLatency = document.querySelector("#metricLatency");
const metricLoss = document.querySelector("#metricLoss");
const metricRps = document.querySelector("#metricRps");
const metricTotal = document.querySelector("#metricTotal");
const simTime = document.querySelector("#simTime");
const eventStream = document.querySelector("#eventStream");
const queueGrid = document.querySelector("#queueGrid");
const inFlightLane = document.querySelector("#inFlightLane");
const deliveredLane = document.querySelector("#deliveredLane");
const capacityFill = document.querySelector("#capacityFill");
const capacityText = document.querySelector("#capacityText");
const capacityMax = document.querySelector("#capacityMax");
const algorithmName = document.querySelector("#algorithmName");
const algorithmDescription = document.querySelector("#algorithmDescription");
const metricCwnd = document.querySelector("#metricCwnd");
const metricSsthresh = document.querySelector("#metricSsthresh");
const metricPhase = document.querySelector("#metricPhase");
const metricDupAck = document.querySelector("#metricDupAck");

const history = {
  viewers: [],
  queue: [],
  latency: [],
  loss: []
};

const textCache = new WeakMap();
const sparkCache = new Map();
const eventRows = new Map();
const queueCells = [];
const deliveredAnimations = new Set();
const eventBuffer = [];

let storedAdminCode = sessionStorage.getItem("tcp-admin-code") || "";
let authed = Boolean(storedAdminCode);
let latestSnapshot = null;
let deliveredLaneCursor = 0;

function mergeEvents(incomingEvents = []) {
  const byId = new Map(eventBuffer.map((event) => [event.id, event]));
  incomingEvents.forEach((event) => {
    if (event?.id) byId.set(event.id, event);
  });

  eventBuffer.splice(
    0,
    eventBuffer.length,
    ...[...byId.values()].sort((a, b) => b.time - a.time).slice(0, 100)
  );

  return eventBuffer;
}

function formatDuration(startedAt) {
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function enterAdmin(snapshot) {
  loginView.classList.add("is-hidden");
  adminView.classList.remove("is-hidden");
  if (snapshot) render(snapshot);
}

function setText(node, value) {
  const text = String(value);
  if (textCache.get(node) === text) return false;
  node.textContent = text;
  textCache.set(node, text);
  return true;
}

function setClassName(node, value) {
  if (node.className === value) return false;
  node.className = value;
  return true;
}

function setStyleProperty(node, property, value) {
  if (node.style.getPropertyValue(property) === value) return false;
  node.style.setProperty(property, value);
  return true;
}

function drawSpark(canvasId, values, color) {
  const canvas = document.querySelector(canvasId);
  const signature = values.join(",");
  if (sparkCache.get(canvasId) === signature) return;
  sparkCache.set(canvasId, signature);

  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, height - 8);
  ctx.lineTo(width, height - 8);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (values.length < 2) return;
  const max = Math.max(1, ...values);
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - 8 - (value / max) * (height - 16);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function pushHistory(key, value) {
  if (history[key].at(-1) === value && history[key].length > 0) return false;
  history[key].push(value);
  if (history[key].length > 34) history[key].shift();
  return true;
}

function packetNode(packet, tone) {
  const node = document.createElement("div");
  node.className = `packet ${tone}`;
  node.dataset.packetId = String(packet.id);
  node.innerHTML = `<span>REQ</span><strong>${packet.shortId}</strong>`;
  return node;
}

function syncPacketLane(container, packets, tone, delayStep) {
  const packetIds = new Set(packets.map((packet) => String(packet.id)));
  [...container.children].forEach((node) => {
    if (!packetIds.has(node.dataset.packetId)) node.remove();
  });

  packets.forEach((packet, index) => {
    let node = container.querySelector(`[data-packet-id="${packet.id}"]`);
    if (!node) {
      node = packetNode(packet, tone);
      node.style.setProperty("--delay", `${(index * delayStep).toFixed(2)}s`);
      container.appendChild(node);
    }
    setStyleProperty(node, "--lane", String(index % 5));
  });
}

function spawnDeliveredPacket(event) {
  if (!event.requestId || deliveredAnimations.has(event.requestId)) return;
  deliveredAnimations.add(event.requestId);

  const node = packetNode(
    {
      id: event.requestId,
      shortId: event.shortId || `#${event.requestId}`
    },
    "lime"
  );
  node.classList.add("delivered-packet");
  node.style.setProperty("--lane", String(deliveredLaneCursor % 5));
  deliveredLaneCursor += 1;

  deliveredLane.appendChild(node);

  const travelDistance = deliveredLane.clientWidth + 156;
  const animation = node.animate(
    [
      { opacity: 0, transform: "translate3d(-78px, 0, 0) scale(0.96)" },
      { opacity: 1, offset: 0.16, transform: "translate3d(12px, 0, 0) scale(1)" },
      { opacity: 1, offset: 0.72, transform: `translate3d(${travelDistance * 0.72}px, 0, 0) scale(1)` },
      { opacity: 0, transform: `translate3d(${travelDistance}px, 0, 0) scale(1)` }
    ],
    {
      duration: 1850,
      easing: "cubic-bezier(0.18, 0.76, 0.24, 1)",
      fill: "forwards"
    }
  );

  animation.finished
    .catch(() => {})
    .finally(() => {
      deliveredAnimations.delete(event.requestId);
      node.remove();
    });
}

function makeQueueCell(index) {
  const cell = document.createElement("div");
  cell.className = "queue-cell empty";
  cell.dataset.index = String(index);
  cell.dataset.packetId = "";
  cell.dataset.state = "";
  cell.innerHTML = "<span></span><strong></strong>";
  return cell;
}

function ensureQueueCells(count) {
  while (queueCells.length < count) {
    const cell = makeQueueCell(queueCells.length);
    queueCells.push(cell);
    queueGrid.appendChild(cell);
  }

  while (queueCells.length > count) {
    const cell = queueCells.pop();
    cell.remove();
  }
}

function syncQueueGrid(snapshot) {
  const visible = snapshot.queued.slice(0, snapshot.queueCapacity);
  const cells = Math.min(snapshot.queueCapacity, 40);
  ensureQueueCells(cells);

  for (let index = 0; index < cells; index += 1) {
    const cell = queueCells[index];
    const packet = visible[index];
    const nextPacketId = packet ? String(packet.id) : "";
    const nextState = packet ? nextPacketId : index === cells - 1 ? "empty-marker" : "empty";
    const nextClass = packet ? "queue-cell filled" : "queue-cell empty";

    if (cell.dataset.packetId !== nextPacketId || cell.dataset.state !== nextState) {
      cell.dataset.packetId = nextPacketId;
      cell.dataset.state = nextState;
      setClassName(cell, nextClass);
      setText(cell.querySelector("span"), packet ? "REQ" : index === cells - 1 ? "?" : "");
      setText(cell.querySelector("strong"), packet ? packet.shortId : "");
    } else if (cell.className !== nextClass) {
      setClassName(cell, nextClass);
    }
  }
}

function renderQueue(snapshot) {
  syncQueueGrid(snapshot);

  syncPacketLane(inFlightLane, snapshot.inFlight.slice(-8), "cyan", -0.22);

  setText(capacityText, snapshot.queueDepth);
  setText(capacityMax, snapshot.queueCapacity);
  setStyleProperty(capacityFill, "width", `${Math.min(100, (snapshot.queueDepth / snapshot.queueCapacity) * 100)}%`);
}

function createEventRow(event) {
  const row = document.createElement("div");
  const timeNode = document.createElement("span");
  const typeNode = document.createElement("strong");
  const idNode = document.createElement("em");
  const messageNode = document.createElement("p");
  row.dataset.eventId = event.id;
  row.append(timeNode, typeNode, idNode, messageNode);
  updateEventRow(row, event);
  return row;
}

function updateEventRow(row, event) {
  setClassName(row, `event-row ${event.type}`);
  const typeLabels = {
    "dup-ack": "DUP-ACK",
    "fast-retransmit": "FAST-RTX",
    "fast-recovery": "FAST-REC",
    retransmit: "RTX"
  };
  const time = new Date(event.time).toLocaleTimeString("zh-CN", {
    hour12: false,
    minute: "2-digit",
    second: "2-digit"
  });
  setText(row.children[0], time);
  setText(row.children[1], typeLabels[event.type] || event.type.toUpperCase());
  setText(row.children[2], event.requestId ? `#${event.requestId}` : "");
  setText(row.children[3], event.message);
}

function renderEvents(events) {
  const visibleEvents = events.slice(0, 100);
  const visibleIds = new Set(visibleEvents.map((event) => event.id));

  for (const [id, row] of eventRows) {
    if (!visibleIds.has(id)) {
      row.remove();
      eventRows.delete(id);
    }
  }

  visibleEvents.forEach((event, index) => {
    let row = eventRows.get(event.id);
    if (!row) {
      row = createEventRow(event);
      eventRows.set(event.id, row);
    } else {
      updateEventRow(row, event);
    }

    const current = eventStream.children[index];
    if (current !== row) {
      eventStream.insertBefore(row, current || null);
    }
  });
}

function renderLiveEvent(event) {
  const events = mergeEvents([event]);
  if (latestSnapshot) {
    latestSnapshot.events = events;
  }
  renderEvents(events);
  eventStream.scrollTop = 0;
}

function render(snapshot) {
  snapshot.events = mergeEvents(snapshot.events || []);
  latestSnapshot = snapshot;
  const algorithmState = snapshot.algorithmState || {};
  setText(metricViewers, snapshot.activeViewers);
  setText(metricQueue, snapshot.queueDepth);
  setText(metricLatency, snapshot.latency);
  setText(metricLoss, snapshot.packetLoss);
  setText(metricRps, snapshot.requestsPerSecond);
  setText(metricTotal, snapshot.totalRequests.toLocaleString("en-US"));
  setText(simTime, formatDuration(snapshot.startedAt));
  setText(pauseButton, snapshot.paused ? "Resume" : "Pause");
  setText(algorithmName, snapshot.algorithm.name);
  setText(algorithmDescription, snapshot.algorithm.description);
  setText(metricCwnd, Number(snapshot.congestionWindow || algorithmState.cwnd || 0).toFixed(2).replace(/\.00$/, ""));
  setText(metricSsthresh, algorithmState.ssthresh || "-");
  setText(metricPhase, algorithmState.phase || "baseline");
  setText(metricDupAck, algorithmState.duplicateAckCount || 0);

  if (algorithmSelect.value !== snapshot.algorithm.id) {
    algorithmSelect.value = snapshot.algorithm.id;
  }

  pushHistory("viewers", snapshot.activeViewers);
  pushHistory("queue", snapshot.queueDepth);
  pushHistory("latency", snapshot.latency);
  pushHistory("loss", snapshot.packetLoss);
  drawSpark("#sparkViewers", history.viewers, "#1597b5");
  drawSpark("#sparkQueue", history.queue, "#d99a18");
  drawSpark("#sparkLatency", history.latency, "#65a85c");
  drawSpark("#sparkLoss", history.loss, "#e45f72");

  renderQueue(snapshot);
  renderEvents(snapshot.events);
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  socket.emit("admin:login", adminCode.value, (result) => {
    if (result?.ok) {
      storedAdminCode = adminCode.value;
      sessionStorage.setItem("tcp-admin-code", storedAdminCode);
      enterAdmin(result.snapshot);
    } else {
      adminCode.value = "";
      adminCode.placeholder = "口令错误，请重试";
      loginForm.classList.add("shake");
      setTimeout(() => loginForm.classList.remove("shake"), 500);
    }
  });
});

pauseButton.addEventListener("click", () => {
  socket.emit("admin:control", { type: "pause", value: !latestSnapshot?.paused });
});

resetButton.addEventListener("click", () => {
  deliveredLane.replaceChildren();
  deliveredAnimations.clear();
  eventBuffer.splice(0, eventBuffer.length);
  socket.emit("admin:control", { type: "reset" });
});

presetSelect.addEventListener("change", () => {
  socket.emit("admin:control", { type: "preset", value: presetSelect.value });
});

algorithmSelect.addEventListener("change", () => {
  socket.emit("admin:control", { type: "algorithm", value: algorithmSelect.value });
});

socket.on("connect", () => {
  if (authed) {
    socket.emit("admin:login", storedAdminCode, (result) => {
      if (result?.ok) enterAdmin(result.snapshot);
      else sessionStorage.removeItem("tcp-admin-code");
    });
  }
});

socket.on("simulation:update", (snapshot) => {
  if (adminView.classList.contains("is-hidden")) return;
  render(snapshot);
});

socket.on("simulation:event", (event) => {
  if (adminView.classList.contains("is-hidden")) return;
  renderLiveEvent(event);
  if (event.type === "delivered") spawnDeliveredPacket(event);
  if (event.type === "reset") {
    eventBuffer.splice(0, eventBuffer.length);
    eventRows.clear();
    eventStream.replaceChildren();
    deliveredLane.replaceChildren();
    deliveredAnimations.clear();
  }
});

setInterval(() => {
  if (latestSnapshot) setText(simTime, formatDuration(latestSnapshot.startedAt));
}, 1000);
