import {
  createSocket,
  formatDuration,
  formatWindow,
  qs,
  setClassName,
  setStyleProperty,
  setText
} from "./shared/ui.js";

const socket = createSocket();

const loginView = qs("#loginView");
const adminView = qs("#adminView");
const loginForm = qs("#loginForm");
const adminCode = qs("#adminCode");
const pauseButton = qs("#pauseButton");
const resetButton = qs("#resetButton");
const presetSelect = qs("#presetSelect");
const bandwidthSelect = qs("#bandwidthSelect");
const aqmToggle = qs("#aqmToggle");
const aqmToggleText = qs("#aqmToggleText");
const walkthroughButton = qs("#walkthroughButton");
const walkthroughProgress = qs("#walkthroughProgress");

const metricViewers = qs("#metricViewers");
const metricQueue = qs("#metricQueue");
const metricLatency = qs("#metricLatency");
const metricLoss = qs("#metricLoss");
const metricRps = qs("#metricRps");
const metricTotal = qs("#metricTotal");
const simTime = qs("#simTime");
const eventStream = qs("#eventStream");
const queueGrid = qs("#queueGrid");
const inFlightLane = qs("#inFlightLane");
const ackLane = qs("#ackLane");
const deliveredLane = qs("#deliveredLane");
const capacityFill = qs("#capacityFill");
const capacityText = qs("#capacityText");
const capacityMax = qs("#capacityMax");
const algorithmName = qs("#algorithmName");
const algorithmDescription = qs("#algorithmDescription");
const metricCwnd = qs("#metricCwnd");
const metricSsthresh = qs("#metricSsthresh");
const metricPhase = qs("#metricPhase");
const metricDupAck = qs("#metricDupAck");
const queuePolicyName = qs("#queuePolicyName");
const queuePolicyDescription = qs("#queuePolicyDescription");
const redAvgLen = qs("#redAvgLen");
const redMinTh = qs("#redMinTh");
const redMaxTh = qs("#redMaxTh");
const redMaxP = qs("#redMaxP");
const redPb = qs("#redPb");
const redPa = qs("#redPa");
const redCount = qs("#redCount");
const redRoll = qs("#redRoll");
const redMarks = qs("#redMarks");
const redForcedMarks = qs("#redForcedMarks");
const redEcnSignals = qs("#redEcnSignals");
const redForcedDrops = qs("#redForcedDrops");

const IN_FLIGHT_VISUAL_DURATION = 2600;
const IN_FLIGHT_EXIT_GRACE = 180;

const history = {
  viewers: [],
  queue: [],
  latency: [],
  loss: []
};

const sparkCache = new Map();
const eventRows = new Map();
const queueCells = [];
const inFlightAnimations = new Map();
const deliveredAnimations = new Set();
const ackAnimations = new Set();
const eventBuffer = [];

let storedAdminCode = sessionStorage.getItem("tcp-admin-code") || "";
let authed = Boolean(storedAdminCode);
let latestSnapshot = null;
let inFlightLaneCursor = 0;
let inFlightFrame = null;
let deliveredLaneCursor = 0;
let ackLaneCursor = 0;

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

function enterAdmin(snapshot) {
  loginView.classList.add("is-hidden");
  adminView.classList.remove("is-hidden");
  if (snapshot) render(snapshot);
}

function drawSpark(canvasId, values, color) {
  const canvas = qs(canvasId);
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
  node.innerHTML = `<span>${packet.kind === "ack" ? "ACK" : "REQ"}</span><strong>${packet.displayId || packet.shortId}</strong>`;
  return node;
}

function clearInFlightLane() {
  if (inFlightFrame) {
    cancelAnimationFrame(inFlightFrame);
    inFlightFrame = null;
  }
  inFlightAnimations.clear();
  inFlightLane.replaceChildren();
  inFlightLaneCursor = 0;
}

function startInFlightLoop() {
  if (inFlightFrame) return;

  const tick = () => {
    const now = performance.now();
    const travelDistance = inFlightLane.clientWidth + 156;

    for (const [packetId, record] of inFlightAnimations) {
      if (record.expiresAt && now >= record.expiresAt) {
        record.node.remove();
        inFlightAnimations.delete(packetId);
        continue;
      }

      const elapsed = Math.max(0, now - record.startedAt);
      const progress = Math.min(1, elapsed / IN_FLIGHT_VISUAL_DURATION);
      const x = -78 + travelDistance * 0.92 * progress;
      const opacity = progress < 0.12 ? progress / 0.12 : 1;
      record.node.style.opacity = String(Math.min(1, opacity));
      record.node.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) scale(1)`;
    }

    if (inFlightAnimations.size) {
      inFlightFrame = requestAnimationFrame(tick);
    } else {
      inFlightFrame = null;
    }
  };

  inFlightFrame = requestAnimationFrame(tick);
}

function syncInFlightLane(packets) {
  const packetIds = new Set(packets.map((packet) => String(packet.id)));
  const now = performance.now();

  for (const [packetId, record] of inFlightAnimations) {
    if (!packetIds.has(packetId)) {
      record.expiresAt ||= Math.max(record.startedAt + IN_FLIGHT_VISUAL_DURATION, now + IN_FLIGHT_EXIT_GRACE);
    }
  }

  packets.forEach((packet) => {
    const packetId = String(packet.id);
    const existing = inFlightAnimations.get(packetId);
    if (existing) {
      existing.expiresAt = null;
      return;
    }

    const node = packetNode(packet, "cyan");
    node.classList.add("in-flight-packet");
    node.style.setProperty("--lane", String(inFlightLaneCursor % 5));
    inFlightLaneCursor += 1;
    inFlightLane.appendChild(node);

    const record = { node, startedAt: performance.now(), expiresAt: null };
    inFlightAnimations.set(packetId, record);
  });

  startInFlightLoop();
}

function spawnDeliveredPacket(event) {
  if (!event.requestId || deliveredAnimations.has(event.requestId)) return;
  deliveredAnimations.add(event.requestId);

  const node = packetNode(
    {
      id: event.requestId,
      shortId: event.shortId || `#${event.requestId}`,
      displayId: event.displayId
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

function spawnAckPacket(event) {
  if (!event.id || ackAnimations.has(event.id)) return;
  ackAnimations.add(event.id);

  const node = packetNode(
    {
      id: event.id,
      displayId: event.displayId || "ACK",
      kind: "ack"
    },
    "pink"
  );
  node.classList.add("ack-packet");
  node.style.setProperty("--lane", String(ackLaneCursor % 4));
  ackLaneCursor += 1;

  ackLane.appendChild(node);

  const travelDistance = ackLane.clientWidth + 190;
  const animation = node.animate(
    [
      { opacity: 0, transform: "translate3d(96px, 0, 0) scale(0.96)" },
      { opacity: 1, offset: 0.14, transform: "translate3d(-10px, 0, 0) scale(1)" },
      { opacity: 1, offset: 0.76, transform: `translate3d(-${travelDistance * 0.76}px, 0, 0) scale(1)` },
      { opacity: 0, transform: `translate3d(-${travelDistance}px, 0, 0) scale(1)` }
    ],
    {
      duration: 2100,
      easing: "cubic-bezier(0.18, 0.76, 0.24, 1)",
      fill: "forwards"
    }
  );

  animation.finished
    .catch(() => {})
    .finally(() => {
      ackAnimations.delete(event.id);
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
    const nextClass = packet ? `queue-cell filled${packet.ecnMarked ? " marked" : ""}` : "queue-cell empty";

    if (cell.dataset.packetId !== nextPacketId || cell.dataset.state !== nextState) {
      cell.dataset.packetId = nextPacketId;
      cell.dataset.state = nextState;
      setClassName(cell, nextClass);
      setText(cell.querySelector("span"), packet ? (packet.ecnMarked ? "ECN" : "REQ") : index === cells - 1 ? "?" : "");
      setText(cell.querySelector("strong"), packet ? packet.displayId || packet.shortId : "");
    } else if (cell.className !== nextClass) {
      setClassName(cell, nextClass);
    }
  }
}

function renderQueue(snapshot) {
  syncQueueGrid(snapshot);

  syncInFlightLane(snapshot.inFlight.slice(-8));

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
    retransmit: "RTX",
    bandwidth: "BANDWIDTH",
    lesson: "LESSON",
    ack: "ACK",
    aqm: "AQM",
    "aqm-mark": "MARK",
    ecn: "ECN"
  };
  const time = new Date(event.time).toLocaleTimeString("zh-CN", {
    hour12: false,
    minute: "2-digit",
    second: "2-digit"
  });
  setText(row.children[0], time);
  setText(row.children[1], typeLabels[event.type] || event.type.toUpperCase());
  setText(row.children[2], event.displayId || (event.requestId ? `#${event.requestId}` : ""));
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

function renderClassroomScript(script = {}) {
  const stepIndex = Number(script.stepIndex || 0);
  const totalSteps = Number(script.totalSteps || 7);
  const isComplete = script.status === "complete";
  const isActive = Boolean(script.active);
  const progress = isComplete ? `${totalSteps}/${totalSteps}` : `${stepIndex}/${totalSteps}`;

  setText(walkthroughProgress, isComplete ? "Walkthrough complete" : `Step ${progress}`);
  setText(walkthroughButton, isComplete ? "Restart Walkthrough" : isActive ? "Next Step" : "Start Walkthrough");
}

function formatProbability(value) {
  return `${Math.round(Number(value || 0) * 1000) / 10}%`;
}

function renderQueuePolicy(queuePolicy = {}) {
  const red = queuePolicy.red || {};
  setText(queuePolicyName, queuePolicy.name || "Drop Tail");
  setText(queuePolicyDescription, queuePolicy.description || "Accept until the queue is full, then drop.");
  setText(redAvgLen, red.averageQueueLength ?? 0);
  setText(redMinTh, red.minThreshold ?? "-");
  setText(redMaxTh, red.maxThreshold ?? "-");
  setText(redMaxP, formatProbability(red.maxProbability));
  setText(redPb, formatProbability(red.lastDropProbability));
  setText(redPa, formatProbability(red.lastFinalProbability));
  setText(redCount, red.count ?? 0);
  setText(redRoll, red.lastRandomRoll === null || red.lastRandomRoll === undefined ? "-" : red.lastRandomRoll);
  setText(redMarks, red.markedPackets ?? 0);
  setText(redForcedMarks, red.forcedMarks ?? 0);
  setText(redEcnSignals, red.ecnSignals ?? 0);
  setText(redForcedDrops, red.forcedDrops ?? 0);
}

function render(snapshot) {
  if (!snapshot.algorithm && latestSnapshot) {
    snapshot = { ...latestSnapshot, ...snapshot, events: snapshot.events || latestSnapshot.events || [] };
  }
  snapshot.events = mergeEvents(snapshot.events || []);
  latestSnapshot = snapshot;
  const algorithmState = snapshot.algorithmState || {};
  setText(metricViewers, snapshot.activeViewers);
  setText(metricQueue, snapshot.queueDepth);
  setText(metricLatency, snapshot.latency);
  setText(metricLoss, snapshot.packetLoss);
  setText(metricRps, snapshot.requestsPerSecond ?? 0);
  setText(metricTotal, Number(snapshot.totalRequests || 0).toLocaleString("en-US"));
  setText(simTime, formatDuration(snapshot.startedAt));
  setText(pauseButton, snapshot.paused ? "Resume" : "Pause");
  setText(algorithmName, snapshot.algorithm.name);
  setText(algorithmDescription, snapshot.algorithm.description);
  setText(metricCwnd, formatWindow(snapshot.congestionWindow || algorithmState.cwnd || 0));
  setText(metricSsthresh, algorithmState.ssthresh || "-");
  setText(metricPhase, algorithmState.phase || "baseline");
  setText(metricDupAck, algorithmState.duplicateAckCount || 0);
  renderClassroomScript(snapshot.classroomScript);
  renderQueuePolicy(snapshot.queuePolicy);

  if (bandwidthSelect.value !== snapshot.bandwidthMode) {
    bandwidthSelect.value = snapshot.bandwidthMode || "smooth";
  }

  if (snapshot.queuePolicy) {
    const enabled = snapshot.queuePolicy.id === "red";
    aqmToggle.checked = enabled;
    setText(aqmToggleText, enabled ? "On: RED marks with ECN" : "Off by default");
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
  clearInFlightLane();
  deliveredLane.replaceChildren();
  ackLane.replaceChildren();
  deliveredAnimations.clear();
  ackAnimations.clear();
  eventBuffer.splice(0, eventBuffer.length);
  socket.emit("admin:control", { type: "reset" });
});

presetSelect.addEventListener("change", () => {
  socket.emit("admin:control", { type: "preset", value: presetSelect.value });
});

bandwidthSelect.addEventListener("change", () => {
  socket.emit("admin:control", { type: "bandwidth", value: bandwidthSelect.value });
});

aqmToggle.addEventListener("change", () => {
  socket.emit("admin:control", { type: "aqm", value: aqmToggle.checked });
});

walkthroughButton.addEventListener("click", () => {
  const script = latestSnapshot?.classroomScript || {};
  const shouldStart = !script.active || script.status === "complete";
  if (shouldStart) {
    clearInFlightLane();
    deliveredLane.replaceChildren();
    ackLane.replaceChildren();
    deliveredAnimations.clear();
    ackAnimations.clear();
    eventBuffer.splice(0, eventBuffer.length);
  }
  socket.emit("admin:control", { type: shouldStart ? "walkthrough" : "walkthrough-next" });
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
  if (event.type === "ack") spawnAckPacket(event);
  if (event.type === "reset") {
    eventBuffer.splice(0, eventBuffer.length);
    eventRows.clear();
    eventStream.replaceChildren();
    clearInFlightLane();
    deliveredLane.replaceChildren();
    ackLane.replaceChildren();
    deliveredAnimations.clear();
    ackAnimations.clear();
  }
});

setInterval(() => {
  if (latestSnapshot) setText(simTime, formatDuration(latestSnapshot.startedAt));
}, 1000);
