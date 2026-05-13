const { getAlgorithm } = require("./congestionAlgorithms");

function createCongestionSimulator({ onUpdate, onEvent }) {
  const viewers = new Map();
  const queue = [];
  const inFlight = [];
  const delivered = [];
  const dropped = [];
  const events = [];

  const state = {
    startedAt: Date.now(),
    paused: false,
    nextRequestId: 4800,
    totalRequests: 0,
    requestsInWindow: [],
    queueCapacity: 40,
    linkCapacity: 9,
    propagationDelay: 850,
    baseLatency: 110,
    jitter: 90,
    algorithmId: "demoDropTail",
    congestionWindow: 18,
    presetName: "Moderate Demo"
  };

  let algorithmRuntime = null;

  const presets = {
    calm: {
      presetName: "Calm Link",
      queueCapacity: 46,
      linkCapacity: 15,
      propagationDelay: 620,
      baseLatency: 70,
      jitter: 40
    },
    moderate: {
      presetName: "Moderate Demo",
      queueCapacity: 40,
      linkCapacity: 9,
      propagationDelay: 850,
      baseLatency: 110,
      jitter: 90
    },
    crowded: {
      presetName: "Crowded Hall",
      queueCapacity: 34,
      linkCapacity: 5,
      propagationDelay: 1180,
      baseLatency: 170,
      jitter: 160
    }
  };

  function currentAlgorithm() {
    return getAlgorithm(state.algorithmId);
  }

  function createAlgorithmRuntime() {
    const algorithm = currentAlgorithm();
    return typeof algorithm.createState === "function" ? algorithm.createState() : null;
  }

  function publicAlgorithmState() {
    const algorithm = currentAlgorithm();
    return typeof algorithm.publicState === "function" ? algorithm.publicState(algorithmRuntime) : null;
  }

  function syncCongestionWindow() {
    const algorithm = currentAlgorithm();
    state.congestionWindow = algorithm.nextWindow({
      currentWindow: state.congestionWindow,
      queueLength: queue.length,
      lossRate: snapshot().packetLoss,
      algorithmState: algorithmRuntime
    });
  }

  function resetAlgorithmRuntime() {
    algorithmRuntime = createAlgorithmRuntime();
    const metrics = publicAlgorithmState();
    state.congestionWindow = metrics?.cwnd || 18;
  }

  resetAlgorithmRuntime();

  function trimCollections() {
    const now = Date.now();
    while (state.requestsInWindow.length && now - state.requestsInWindow[0] > 1000) {
      state.requestsInWindow.shift();
    }

    while (delivered.length > 14) delivered.shift();
    while (dropped.length > 14) dropped.shift();
    while (events.length > 120) events.shift();
  }

  function publicPacket(packet) {
    return {
      id: packet.id,
      shortId: `#${packet.id}`,
      viewerId: packet.viewerId,
      viewerName: viewers.get(packet.viewerId)?.name || "Audience",
      createdAt: packet.createdAt,
      queuedAt: packet.queuedAt,
      finishedAt: packet.finishedAt || null,
      status: packet.status,
      size: packet.size,
      label: packet.label || "",
      latency: packet.latency || null
    };
  }

  function pushEvent(type, message, packet) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type,
      message,
      requestId: packet?.id || null,
      shortId: packet?.id ? `#${packet.id}` : "",
      viewerId: packet?.viewerId || null,
      viewerName: packet?.viewerId ? viewers.get(packet.viewerId)?.name || "Audience" : "",
      latency: packet?.latency || null,
      time: Date.now()
    };
    events.unshift(event);
    onEvent(event);
  }

  function snapshot() {
    trimCollections();
    const now = Date.now();
    const algorithm = currentAlgorithm();
    const algorithmMetrics = publicAlgorithmState();
    const recentDelivered = delivered.filter((packet) => now - packet.finishedAt < 8000);
    const recentDropped = dropped.filter((packet) => now - packet.finishedAt < 8000);
    const recentFinished = recentDelivered.concat(recentDropped);
    const averageLatency = recentDelivered.length
      ? Math.round(recentDelivered.reduce((sum, packet) => sum + packet.latency, 0) / recentDelivered.length)
      : Math.round(state.baseLatency + queue.length * 11);
    const packetLoss = recentFinished.length
      ? Math.round((recentDropped.length / recentFinished.length) * 1000) / 10
      : 0;

    return {
      startedAt: state.startedAt,
      paused: state.paused,
      presetName: state.presetName,
      activeViewers: viewers.size,
      totalRequests: state.totalRequests,
      requestsPerSecond: state.requestsInWindow.length,
      queueDepth: queue.length,
      queueCapacity: state.queueCapacity,
      latency: averageLatency,
      packetLoss,
      linkCapacity: state.linkCapacity,
      propagationDelay: state.propagationDelay,
      algorithm,
      algorithmState: algorithmMetrics,
      ssthresh: algorithmMetrics?.ssthresh || null,
      congestionPhase: algorithmMetrics?.phase || "",
      duplicateAckCount: algorithmMetrics?.duplicateAckCount || 0,
      congestionWindow: state.congestionWindow,
      inFlight: inFlight.slice(-18).map(publicPacket),
      queued: queue.slice(0, state.queueCapacity).map(publicPacket),
      delivered: delivered.filter((packet) => now - packet.finishedAt < 2600).slice(-10).map(publicPacket),
      dropped: dropped.slice(-10).map(publicPacket),
      events: events.slice(0, 100)
    };
  }

  function broadcast() {
    onUpdate(snapshot());
  }

  function enqueueRetransmission(originalPacket) {
    const retransmission = {
      ...originalPacket,
      createdAt: Date.now(),
      queuedAt: Date.now(),
      finishedAt: null,
      latency: null,
      status: "queued",
      retransmission: true
    };

    queue.unshift(retransmission);
    pushEvent("retransmit", `Fast retransmit ${retransmission.shortId || `#${retransmission.id}`}`, retransmission);
  }

  function applyAlgorithmEffects(effects, packet) {
    if (!effects) return;

    if (Array.isArray(effects.events)) {
      effects.events.forEach((event) => {
        pushEvent(event.type, event.message, event.packet || packet);
      });
    }

    if (effects.retransmit) {
      enqueueRetransmission(effects.retransmit);
    }

    syncCongestionWindow();
  }

  function setRenoRuntime(updates) {
    if (!algorithmRuntime) return;
    Object.assign(algorithmRuntime, updates);
    syncCongestionWindow();
    broadcast();
  }

  function simulateRenoFastRetransmit(viewerId) {
    const viewer = viewers.get(viewerId);
    const packet = {
      id: ++state.nextRequestId,
      viewerId,
      size: 1,
      label: "reno-demo-M3",
      createdAt: Date.now(),
      status: "demo"
    };
    const viewerName = viewer?.name || "Audience";
    const startCwnd = Math.max(12, Math.round(Number(state.congestionWindow || 12)));
    const nextSsthresh = Math.max(2, Math.floor(startCwnd / 2));

    pushEvent("loss", `${viewerName}: simulate M3 lost; receiver keeps ACKing M2`, packet);
    setRenoRuntime({
      cwnd: startCwnd,
      ssthresh: algorithmRuntime?.ssthresh || 64,
      phase: "congestion-avoidance",
      duplicateAckCount: 0,
      duplicateAckFor: 2
    });

    const steps = [
      () => {
        setRenoRuntime({ duplicateAckCount: 1, duplicateAckFor: 2 });
        pushEvent("dup-ack", "Duplicate ACK for M2 (1/3)", packet);
      },
      () => {
        setRenoRuntime({ duplicateAckCount: 2, duplicateAckFor: 2 });
        pushEvent("dup-ack", "Duplicate ACK for M2 (2/3)", packet);
      },
      () => {
        setRenoRuntime({
          ssthresh: nextSsthresh,
          cwnd: nextSsthresh + 3,
          phase: "fast-recovery",
          duplicateAckCount: 3,
          duplicateAckFor: 2,
          retransmissions: (algorithmRuntime?.retransmissions || 0) + 1
        });
        pushEvent("dup-ack", "Duplicate ACK for M2 (3/3)", packet);
        pushEvent("fast-retransmit", `Fast retransmit M3: ssthresh=${nextSsthresh}, cwnd=${nextSsthresh + 3}`, packet);
      },
      () => {
        setRenoRuntime({
          cwnd: nextSsthresh + 4,
          duplicateAckCount: 4,
          duplicateAckFor: 2
        });
        pushEvent("dup-ack", `Additional duplicate ACK for M2: cwnd=${nextSsthresh + 4}`, packet);
      },
      () => {
        setRenoRuntime({
          cwnd: nextSsthresh,
          phase: "congestion-avoidance",
          duplicateAckCount: 0,
          duplicateAckFor: 3,
          pendingLoss: null,
          recoveringSeq: null
        });
        pushEvent("fast-recovery", `New ACK for M3: cwnd=ssthresh=${nextSsthresh}, enter congestion avoidance`, packet);
      }
    ];

    steps.forEach((step, index) => {
      setTimeout(step, 520 * (index + 1));
    });
  }

  function addViewer(id) {
    viewers.set(id, {
      id,
      name: `Viewer ${String(id).slice(0, 4)}`,
      sent: 0,
      delivered: 0,
      dropped: 0,
      lastLatency: null
    });
    broadcast();
  }

  function removeViewer(id) {
    viewers.delete(id);
    broadcast();
  }

  function setViewerName(id, name) {
    const viewer = viewers.get(id);
    if (!viewer) return;
    const cleanName = String(name || "").trim().slice(0, 20);
    if (cleanName) viewer.name = cleanName;
  }

  function viewerStats(id) {
    return viewers.get(id) || null;
  }

  function acceptRequest(viewerId, input) {
    const viewer = viewers.get(viewerId);
    if (!viewer) {
      return { ok: false, status: "unknown-viewer" };
    }

    if (state.paused) {
      return { ok: false, status: "paused" };
    }

    const packet = {
      id: ++state.nextRequestId,
      viewerId,
      size: input.size,
      label: input.label,
      createdAt: Date.now(),
      status: "in-flight"
    };

    state.totalRequests += 1;
    state.requestsInWindow.push(packet.createdAt);
    viewer.sent += 1;
    inFlight.push(packet);
    pushEvent("req", "New tiny request", packet);

    setTimeout(() => {
      const index = inFlight.findIndex((item) => item.id === packet.id);
      if (index >= 0) inFlight.splice(index, 1);

      const algorithm = currentAlgorithm();
      const decision = algorithm.decide({
        queueLength: queue.length,
        capacity: state.queueCapacity,
        request: packet,
        state: snapshot(),
        algorithmState: algorithmRuntime
      });

      if (decision === "drop") {
        packet.status = "dropped";
        packet.finishedAt = Date.now();
        dropped.push(packet);
        viewer.dropped += 1;
        pushEvent("dropped", "Queue full: packet dropped", packet);
        applyAlgorithmEffects(
          typeof algorithm.onPacketDropped === "function"
            ? algorithm.onPacketDropped({ packet, algorithmState: algorithmRuntime, state: snapshot() })
            : null,
          packet
        );
      } else {
        packet.status = "queued";
        packet.queuedAt = Date.now();
        queue.push(packet);
        pushEvent("queued", `Queued at depth ${queue.length}`, packet);
      }
      broadcast();
    }, 180 + Math.random() * 280);

    broadcast();
    return { ok: true, status: "accepted", requestId: packet.id, viewer };
  }

  function completePacket(packet) {
    const viewer = viewers.get(packet.viewerId);
    const queueDelay = Math.max(0, Date.now() - packet.queuedAt);
    const latency = Math.round(state.baseLatency + state.propagationDelay * 0.12 + queueDelay * 0.26 + Math.random() * state.jitter);
    packet.status = "delivered";
    packet.finishedAt = Date.now();
    packet.latency = latency;
    delivered.push(packet);

    if (viewer) {
      viewer.delivered += 1;
      viewer.lastLatency = latency;
    }

    pushEvent("delivered", `Delivered in ${latency}ms`, packet);
    applyAlgorithmEffects(
      typeof currentAlgorithm().onPacketAcked === "function"
        ? currentAlgorithm().onPacketAcked({ packet, algorithmState: algorithmRuntime, state: snapshot() })
        : null,
      packet
    );
  }

  function processQueue() {
    if (state.paused) return;
    const budget = Math.max(1, Math.round(state.linkCapacity / 3));
    for (let i = 0; i < budget; i += 1) {
      const packet = queue.shift();
      if (!packet) break;
      setTimeout(() => completePacket(packet), state.propagationDelay * 0.24 + Math.random() * 220);
    }
    syncCongestionWindow();
    broadcast();
  }

  function reset() {
    queue.splice(0, queue.length);
    inFlight.splice(0, inFlight.length);
    delivered.splice(0, delivered.length);
    dropped.splice(0, dropped.length);
    events.splice(0, events.length);
    state.startedAt = Date.now();
    state.totalRequests = 0;
    state.requestsInWindow = [];
    state.nextRequestId = 4800;
    resetAlgorithmRuntime();
    for (const viewer of viewers.values()) {
      viewer.sent = 0;
      viewer.delivered = 0;
      viewer.dropped = 0;
      viewer.lastLatency = null;
    }
    pushEvent("reset", "Simulation reset");
    broadcast();
  }

  function applyControl(action) {
    const type = String(action.type || "");
    if (type === "pause") {
      state.paused = Boolean(action.value);
      pushEvent(state.paused ? "paused" : "resumed", state.paused ? "Simulation paused" : "Simulation resumed");
    }
    if (type === "reset") reset();
    if (type === "preset") {
      const preset = presets[action.value] || presets.moderate;
      Object.assign(state, preset);
      pushEvent("preset", `Network preset: ${state.presetName}`);
    }
    if (type === "algorithm") {
      state.algorithmId = String(action.value || "demoDropTail");
      resetAlgorithmRuntime();
      pushEvent("algorithm", `Algorithm selected: ${currentAlgorithm().name}`);
    }
    broadcast();
  }

  setInterval(processQueue, 650);
  setInterval(broadcast, 1000);

  return {
    addViewer,
    removeViewer,
    setViewerName,
    viewerStats,
    acceptRequest,
    applyControl,
    simulateRenoFastRetransmit,
    snapshot
  };
}

module.exports = {
  createCongestionSimulator
};
