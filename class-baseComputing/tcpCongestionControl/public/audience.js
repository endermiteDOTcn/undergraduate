import { clampNumber, createSocket, formatWindow, qs } from "./shared/ui.js";

const socket = createSocket();

const sendButton = qs("#sendButton");
const burstButton = qs("#burstButton");
const fastRetransmitDemoButton = qs("#fastRetransmitDemoButton");
const deviceCountInput = qs("#deviceCount");
const connectionText = qs("#connectionText");
const sentCount = qs("#sentCount");
const bufferCount = qs("#bufferCount");
const senderCwnd = qs("#senderCwnd");
const senderSsthresh = qs("#senderSsthresh");
const senderPhase = qs("#senderPhase");
const senderDupAck = qs("#senderDupAck");
const lastLatency = qs("#lastLatency");
const lostCount = qs("#lostCount");
const activeViewers = qs("#activeViewers");
const queueDepth = qs("#queueDepth");
const queueCapacity = qs("#queueCapacity");
const toastHost = qs("#toastHost");
const renoLog = qs("#renoLog");

const viewer = {
  sent: 0,
  dropped: 0,
  lastLatency: "--"
};

const senderControl = {
  cwnd: 1,
  ssthresh: 64,
  phase: "slow-start",
  duplicateAckCount: 0,
  duplicateAckFor: 0,
  round: 1,
  roundStartCwnd: 1,
  roundAckTarget: 1,
  roundAckCount: 0,
  retransmissions: 0
};

const senderBuffer = [];
const outstandingRequests = new Map();
const MAX_SENDER_BUFFER = 1000;
const MIN_DRAIN_DELAY = 24;
const DEFAULT_INITIAL_SSTHRESH = 64;

let latestSnapshot = null;
let clientInFlight = 0;
let drainTimer = null;
let nextDrainAt = 0;
let demoTimer = null;
let lastEcnEpoch = 0;

function toast(message, tone = "cyan") {
  const item = document.createElement("div");
  item.className = `toast ${tone}`;
  item.textContent = message;
  toastHost.appendChild(item);
  setTimeout(() => item.remove(), 2300);
}

function addRenoLog(message) {
  const item = document.createElement("div");
  item.textContent = message;
  renoLog.prepend(item);
}

function clearDemoTimer() {
  if (!demoTimer) return;
  clearInterval(demoTimer);
  demoTimer = null;
}

function renderViewer() {
  sentCount.textContent = viewer.sent;
  bufferCount.textContent = senderBuffer.length;
  senderCwnd.textContent = formatWindow(senderControl.cwnd);
  senderSsthresh.textContent = senderControl.ssthresh;
  senderPhase.textContent = senderControl.phase;
  senderDupAck.textContent = senderControl.duplicateAckCount;
  lostCount.textContent = viewer.dropped;
  lastLatency.textContent = viewer.lastLatency;
  burstButton.disabled = senderBuffer.length >= MAX_SENDER_BUFFER;
  burstButton.textContent = senderBuffer.length > 0 ? "缓冲中..." : "一键模拟";
}

function clampDeviceCount(value) {
  return clampNumber(value, 1, 200, 1);
}

function playSendMotion() {
  sendButton.classList.remove("burst");
  void sendButton.offsetWidth;
  sendButton.classList.add("burst");
}

function resetSenderControl({ clearLog = false } = {}) {
  senderControl.cwnd = 1;
  senderControl.ssthresh = getInitialSsthresh();
  senderControl.phase = "slow-start";
  senderControl.duplicateAckCount = 0;
  senderControl.duplicateAckFor = 0;
  senderControl.round = 1;
  senderControl.roundStartCwnd = 1;
  senderControl.roundAckTarget = 1;
  senderControl.roundAckCount = 0;
  senderControl.retransmissions = 0;
  if (clearLog) renoLog.replaceChildren();
  renderViewer();
}

function clearSenderQueue() {
  senderBuffer.splice(0, senderBuffer.length);
  for (const timeout of outstandingRequests.values()) clearTimeout(timeout);
  outstandingRequests.clear();
  clientInFlight = 0;
}


function getWindowShare() {
  return Math.max(1, Math.floor(senderControl.cwnd));
}

function getInitialSsthresh() {
  const capacity = Number(latestSnapshot?.queueCapacity || 0);
  return Math.max(DEFAULT_INITIAL_SSTHRESH, capacity * 2 || DEFAULT_INITIAL_SSTHRESH);
}

function getDrainDelay() {
  if (!latestSnapshot) return MIN_DRAIN_DELAY;
  const senderCount = Math.max(1, Number(latestSnapshot.activeViewers || 1) - 1);
  const linkBudget = Math.max(1, Math.round(Number(latestSnapshot.linkCapacity || 1) / 3));
  return Math.max(MIN_DRAIN_DELAY, Math.ceil((senderCount / linkBudget) * 18));
}

function scheduleDrain(delay = 0, options = {}) {
  if (options.force && drainTimer) {
    clearTimeout(drainTimer);
    drainTimer = null;
  }
  if (drainTimer) return;
  drainTimer = setTimeout(() => {
    drainTimer = null;
    drainSenderBuffer();
  }, delay);
}

function triggerDrainNow() {
  nextDrainAt = 0;
  scheduleDrain(0, { force: true });
}

function markRequestFinished(requestId) {
  if (!outstandingRequests.has(requestId)) return;
  clearTimeout(outstandingRequests.get(requestId));
  outstandingRequests.delete(requestId);
  clientInFlight = Math.max(0, clientInFlight - 1);
  triggerDrainNow();
  renderViewer();
}

function resetSlowStartRound() {
  senderControl.roundStartCwnd = senderControl.cwnd;
  senderControl.roundAckTarget = Math.max(1, Math.floor(senderControl.cwnd));
  senderControl.roundAckCount = 0;
}

function onSenderAck() {
  const before = senderControl.cwnd;
  senderControl.duplicateAckCount = 0;
  if (senderControl.phase === "slow-start" && senderControl.cwnd < senderControl.ssthresh) {
    senderControl.cwnd += 1;
    senderControl.roundAckCount += 1;
    if (senderControl.cwnd >= senderControl.ssthresh) {
      senderControl.phase = "congestion-avoidance";
      addRenoLog(`Slow start hits ssthresh=${senderControl.ssthresh}; enter congestion avoidance`);
    } else if (senderControl.roundAckCount >= senderControl.roundAckTarget) {
      addRenoLog(
        `RTT ${senderControl.round}: ${senderControl.roundAckTarget} ACKs, cwnd ${formatWindow(senderControl.roundStartCwnd)} -> ${formatWindow(senderControl.cwnd)}`
      );
      senderControl.round += 1;
      resetSlowStartRound();
    }
  } else {
    senderControl.phase = "congestion-avoidance";
    senderControl.cwnd += 1 / Math.max(1, senderControl.cwnd);
    if (Math.floor(before) !== Math.floor(senderControl.cwnd)) {
      addRenoLog(`Congestion avoidance: cwnd ${formatWindow(before)} -> ${formatWindow(senderControl.cwnd)}`);
    }
  }
  triggerDrainNow();
  renderViewer();
}

function onSenderLoss() {
  senderControl.ssthresh = Math.max(2, Math.floor(senderControl.cwnd / 2));
  senderControl.cwnd = senderControl.ssthresh;
  senderControl.phase = "congestion-avoidance";
  senderControl.duplicateAckCount = 0;
  resetSlowStartRound();
  addRenoLog(`Loss signal: ssthresh=${senderControl.ssthresh}, cwnd=${senderControl.cwnd}`);
  triggerDrainNow();
  renderViewer();
}

function onSenderEcn(signal = {}) {
  const ecnEpoch = Number(signal.ecnEpoch || 0);
  if (ecnEpoch && ecnEpoch <= lastEcnEpoch) return;
  if (ecnEpoch) lastEcnEpoch = ecnEpoch;
  senderControl.ssthresh = Math.max(2, Math.floor(senderControl.cwnd / 2));
  senderControl.cwnd = senderControl.ssthresh;
  senderControl.phase = "congestion-avoidance";
  senderControl.duplicateAckCount = 0;
  resetSlowStartRound();
  addRenoLog(`ECN signal: ssthresh=${senderControl.ssthresh}, cwnd=${senderControl.cwnd}; no retransmission needed`);
  triggerDrainNow();
  renderViewer();
}

function onDuplicateAck(ackFor) {
  senderControl.duplicateAckFor = ackFor;
  senderControl.duplicateAckCount += 1;

  if (senderControl.duplicateAckCount < 3) {
    addRenoLog(`Duplicate ACK for M${ackFor}: ${senderControl.duplicateAckCount}/3`);
  } else if (senderControl.duplicateAckCount === 3) {
    addRenoLog(`Duplicate ACK for M${ackFor}: 3/3`);
    senderControl.ssthresh = Math.max(2, Math.floor(senderControl.cwnd / 2));
    senderControl.cwnd = senderControl.ssthresh + 3;
    senderControl.phase = "fast-recovery";
    senderControl.retransmissions += 1;
    resetSlowStartRound();
    addRenoLog(`Fast retransmit M${ackFor + 1}: ssthresh=${senderControl.ssthresh}, cwnd=ssthresh+3=${senderControl.cwnd}`);
  } else if (senderControl.duplicateAckCount > 3 && senderControl.phase === "fast-recovery") {
    senderControl.cwnd += 1;
    addRenoLog(`Additional duplicate ACK for M${ackFor}: cwnd=${senderControl.cwnd}`);
  }

  renderViewer();
}

function onRecoveryAck(ackedSeq) {
  senderControl.cwnd = senderControl.ssthresh;
  senderControl.phase = "congestion-avoidance";
  senderControl.duplicateAckCount = 0;
  senderControl.duplicateAckFor = ackedSeq;
  resetSlowStartRound();
  addRenoLog(`New ACK for M${ackedSeq}: cwnd=ssthresh=${senderControl.ssthresh}; enter congestion avoidance`);
  triggerDrainNow();
  renderViewer();
}

function sendBufferedRequest(item) {
  clientInFlight += 1;
  socket.emit("request:send", { size: 1, ...item.payload }, (result) => {
    if (!result?.ok) {
      clientInFlight = Math.max(0, clientInFlight - 1);
      if (result?.status === "paused") {
        senderBuffer.unshift(item);
        toast("模拟已暂停，请求保留在发送缓冲区", "coral");
      } else {
        toast("请求未发送", "coral");
      }
      if (item.onDone) item.onDone(false, result);
      renderViewer();
      scheduleDrain(getDrainDelay());
      return;
    }

    viewer.sent = result.viewer?.sent ?? viewer.sent + 1;
    if (result.requestId) {
      const timeout = setTimeout(() => {
        outstandingRequests.delete(result.requestId);
        clientInFlight = Math.max(0, clientInFlight - 1);
        onSenderLoss();
        triggerDrainNow();
        renderViewer();
      }, Math.max(12000, Number(latestSnapshot?.propagationDelay || 1000) * 8));
      outstandingRequests.set(result.requestId, timeout);
    } else {
      clientInFlight = Math.max(0, clientInFlight - 1);
    }

    renderViewer();
    if (item.onDone) item.onDone(true, result);
  });
}

function drainSenderBuffer() {
  renderViewer();
  if (!senderBuffer.length) return;
  if (!socket.connected || latestSnapshot?.paused) {
    scheduleDrain(160);
    return;
  }

  const now = Date.now();
  if (now < nextDrainAt) {
    scheduleDrain(nextDrainAt - now);
    return;
  }

  const windowSpace = Math.max(0, getWindowShare() - clientInFlight);
  const sendBudget = Math.min(senderBuffer.length, windowSpace);
  if (sendBudget <= 0) {
    scheduleDrain(getDrainDelay());
    return;
  }

  for (let index = 0; index < sendBudget; index += 1) {
    sendBufferedRequest(senderBuffer.shift());
  }

  nextDrainAt = Date.now() + getDrainDelay();
  if (senderBuffer.length) scheduleDrain(getDrainDelay());
}

function enqueueRequest(payload = {}, onDone) {
  if (senderBuffer.length >= MAX_SENDER_BUFFER) {
    toast("发送缓冲区已满，请稍后再试", "coral");
    if (onDone) onDone(false, { ok: false, status: "sender-buffer-full" });
    return false;
  }

  const wasIdle = senderBuffer.length === 0 && clientInFlight === 0;
  senderBuffer.push({ payload, onDone, enqueuedAt: Date.now() });
  if (wasIdle && Number(latestSnapshot?.activeViewers || 1) > 1) {
    nextDrainAt = Math.max(nextDrainAt, Date.now() + Math.floor(Math.random() * getDrainDelay()));
  }
  renderViewer();
  scheduleDrain(0);
  return true;
}

socket.on("connect", () => {
  connectionText.textContent = "已连接";
  socket.emit("audience:hello", { name: localStorage.getItem("tcpViewerName") || "" });
  scheduleDrain(0);
});

socket.on("disconnect", () => {
  connectionText.textContent = "连接断开";
});

socket.on("viewer:ready", (stats) => {
  if (!stats) return;
  viewer.sent = stats.sent || 0;
  viewer.dropped = stats.dropped || 0;
  viewer.lastLatency = stats.lastLatency || "--";
  renderViewer();
});

socket.on("simulation:update", (snapshot) => {
  latestSnapshot = snapshot;
  activeViewers.textContent = snapshot.activeViewers;
  queueDepth.textContent = snapshot.queueDepth;
  queueCapacity.textContent = snapshot.queueCapacity;
  scheduleDrain(0);
});

socket.on("simulation:event", (event) => {
  if (event.viewerId && event.viewerId !== socket.id) return;

  if (event.type === "delivered") {
    markRequestFinished(event.requestId);
    if (event.latency) {
      viewer.lastLatency = event.latency;
    }

    const match = String(event.message).match(/(\d+)ms/);
    if (match) {
      viewer.lastLatency = match[1];
    }

    onSenderAck();
  }

  if (event.type === "dropped") {
    markRequestFinished(event.requestId);
    onSenderLoss();
    viewer.dropped += 1;
    toast(`REQ ${event.shortId || `#${event.requestId}`} 被丢弃`, "coral");
  }

  if (event.type === "reset") {
    clearSenderQueue();
    lastEcnEpoch = 0;
    resetSenderControl({ clearLog: true });
  }

  renderViewer();
});

socket.on("ecn:signal", (signal) => {
  onSenderEcn(signal);
  toast(`${signal.displayId || signal.shortId || "REQ"} 收到 ECN 控制信号，已降速一次`, "cyan");
});

sendButton.addEventListener("click", () => {
  playSendMotion();
  enqueueRequest({}, (_ok, result) => {
    if (!result?.ok) return;
    toast(`REQ #${result.requestId} 已离开发送缓冲区`, "cyan");
  });
});

burstButton.addEventListener("click", () => {
  clearDemoTimer();
  if (senderBuffer.length === 0 && clientInFlight === 0) {
    resetSenderControl({ clearLog: true });
    addRenoLog(`Connection starts sending: cwnd=1 MSS, initial ssthresh=${senderControl.ssthresh}`);
  }
  const count = clampDeviceCount(deviceCountInput.value);
  deviceCountInput.value = count;
  playSendMotion();
  toast(`${count} 个设备已进入发送缓冲区`, "cyan");
  for (let index = 0; index < count; index += 1) {
    enqueueRequest({ label: `device-${index + 1}` });
  }
});

fastRetransmitDemoButton.addEventListener("click", () => {
  clearDemoTimer();
  clearSenderQueue();
  resetSenderControl({ clearLog: true });
  senderControl.cwnd = 12;
  senderControl.ssthresh = getInitialSsthresh();
  senderControl.phase = "congestion-avoidance";
  renderViewer();
  addRenoLog("Simulate: M3 is lost, receiver keeps ACKing M2");
  socket.emit("reno:demo", { type: "fast-retransmit" });

  const steps = [
    () => onDuplicateAck(2),
    () => onDuplicateAck(2),
    () => onDuplicateAck(2),
    () => onDuplicateAck(2),
    () => onRecoveryAck(3)
  ];
  let step = 0;
  demoTimer = setInterval(() => {
    steps[step]();
    step += 1;
    if (step >= steps.length) clearDemoTimer();
  }, 760);
});
