const { getAlgorithm } = require("./congestionAlgorithms");

function createCongestionSimulator({ onUpdate, onEvent, onEcnSignal }) {
  const QUEUE_VISUAL_CELL_LIMIT = 40;
  const viewers = new Map();
  const queue = [];
  const inFlight = [];
  const ackFlight = [];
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
    algorithmId: "tcpReno",
    queuePolicy: "dropTail",
    congestionWindow: 18,
    presetName: "Moderate Demo",
    bandwidthMode: "smooth",
    red: {
      maxProbability: 0.2,
      count: 0,
      averageQueueLength: 0,
      lastDropProbability: 0,
      lastFinalProbability: 0,
      lastRandomRoll: null,
      markedPackets: 0,
      forcedMarks: 0,
      forcedDrops: 0,
      ecnSignalActive: false,
      ecnEpoch: 0,
      ecnSignals: 0
    }
  };

  let algorithmRuntime = null;
  const classroomPackets = new Map();

  const classroomScript = {
    active: false,
    stepIndex: 0,
    totalSteps: 7,
    title: "Ready",
    detail: "Start the Reno walkthrough when the class is ready.",
    status: "idle"
  };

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

  const bandwidthProfiles = {
    low: {
      id: "low",
      name: "Low Bandwidth",
      eventLimit: 18,
      inFlightLimit: 8,
      ackLimit: 6,
      queueLimit: 20,
      deliveredLimit: 4,
      droppedLimit: 4
    },
    smooth: {
      id: "smooth",
      name: "Smooth",
      eventLimit: 48,
      inFlightLimit: 12,
      ackLimit: 8,
      queueLimit: 32,
      deliveredLimit: 7,
      droppedLimit: 7
    },
    high: {
      id: "high",
      name: "High Precision",
      eventLimit: 100,
      inFlightLimit: 18,
      ackLimit: 12,
      queueLimit: 40,
      deliveredLimit: 10,
      droppedLimit: 10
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

  function currentBandwidthProfile() {
    return bandwidthProfiles[state.bandwidthMode] || bandwidthProfiles.smooth;
  }

  function roundMetric(value) {
    return Math.round(value * 1000) / 1000;
  }

  function redThresholds() {
    const minThreshold = Math.max(3, Math.round(state.queueCapacity * 0.35));
    const maxThreshold = Math.max(minThreshold + 1, Math.round(state.queueCapacity * 0.75));
    return { minThreshold, maxThreshold };
  }

  function resetRedRuntime() {
    Object.assign(state.red, {
      count: 0,
      averageQueueLength: 0,
      lastDropProbability: 0,
      lastFinalProbability: 0,
      lastRandomRoll: null,
      markedPackets: 0,
      forcedMarks: 0,
      forcedDrops: 0,
      ecnSignalActive: false,
      ecnEpoch: 0,
      ecnSignals: 0
    });
  }

  function publicQueuePolicyState() {
    const { minThreshold, maxThreshold } = redThresholds();
    return {
      id: state.queuePolicy,
      name: state.queuePolicy === "red" ? "AQM RED" : "Drop Tail",
      description:
        state.queuePolicy === "red"
          ? "Random Early Detection marks packets with ECN before the bottleneck queue is full."
          : "AQM/RED is off. Drop Tail accepts until the queue is full, then drops.",
      red: {
        minThreshold,
        maxThreshold,
        maxProbability: state.red.maxProbability,
        count: state.red.count,
        averageQueueLength: roundMetric(state.red.averageQueueLength),
        lastDropProbability: roundMetric(state.red.lastDropProbability),
        lastFinalProbability: roundMetric(state.red.lastFinalProbability),
        lastRandomRoll: state.red.lastRandomRoll === null ? null : roundMetric(state.red.lastRandomRoll),
        markedPackets: state.red.markedPackets,
        forcedMarks: state.red.forcedMarks,
        forcedDrops: state.red.forcedDrops,
        ecnSignalActive: state.red.ecnSignalActive,
        ecnEpoch: state.red.ecnEpoch,
        ecnSignals: state.red.ecnSignals
      }
    };
  }

  function refreshEcnSignalGate(queueLength = queue.length) {
    const { minThreshold } = redThresholds();
    if (queueLength < minThreshold) {
      state.red.ecnSignalActive = false;
    }
  }

  function decideRedAdmission() {
    const queueLength = queue.length;
    const { minThreshold, maxThreshold } = redThresholds();
    const avgLength = queueLength;
    const red = state.red;

    red.averageQueueLength = avgLength;
    refreshEcnSignalGate(queueLength);

    if (queueLength >= state.queueCapacity) {
      red.count = 0;
      red.forcedDrops += 1;
      red.lastDropProbability = 1;
      red.lastFinalProbability = 1;
      red.lastRandomRoll = null;
      return {
        action: "drop",
        type: "forced",
        message: `RED max/full drop: avg_len=${avgLength}, max_th=${maxThreshold}`
      };
    }

    if (avgLength < minThreshold) {
      red.count += 1;
      red.lastDropProbability = 0;
      red.lastFinalProbability = 0;
      red.lastRandomRoll = null;
      return { action: "queue" };
    }

    if (avgLength >= maxThreshold) {
      red.count = 0;
      red.forcedMarks += 1;
      red.markedPackets += 1;
      red.lastDropProbability = 1;
      red.lastFinalProbability = 1;
      red.lastRandomRoll = null;
      return {
        action: "mark",
        type: "forced",
        message: `RED ECN mark: avg_len=${avgLength}, max_th=${maxThreshold}`
      };
    }

    const denominator = Math.max(1, maxThreshold - minThreshold);
    const pb = red.maxProbability * ((avgLength - minThreshold) / denominator);
    const paDenominator = 1 - red.count * pb;
    const pa = paDenominator <= 0 ? 1 : Math.min(1, pb / paDenominator);
    const roll = Math.random();

    red.lastDropProbability = pb;
    red.lastFinalProbability = pa;
    red.lastRandomRoll = roll;

    if (roll < pa) {
      red.count = 0;
      red.markedPackets += 1;
      return {
        action: "mark",
        type: "early",
        message: `RED ECN mark: avg_len=${avgLength}, Pb=${roundMetric(pb)}, Pa=${roundMetric(pa)}`
      };
    }

    red.count += 1;
    return { action: "queue" };
  }

  function decideQueueAdmission(packet) {
    if (state.queuePolicy === "red") {
      return decideRedAdmission(packet);
    }

    const algorithm = currentAlgorithm();
    const decision = algorithm.decide({
      queueLength: queue.length,
      capacity: state.queueCapacity,
      request: packet,
      state: snapshot(),
      algorithmState: algorithmRuntime
    });

    return {
      action: decision === "drop" ? "drop" : "queue",
      type: "tail",
      message: "Queue full: packet dropped"
    };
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
    while (ackFlight.length > 18) ackFlight.shift();
    while (dropped.length > 14) dropped.shift();
    while (events.length > 120) events.shift();
  }

  function publicPacket(packet) {
    return {
      id: packet.id,
      shortId: `#${packet.id}`,
      displayId: packet.label || `#${packet.id}`,
      viewerId: packet.viewerId,
      viewerName: viewers.get(packet.viewerId)?.name || "Audience",
      createdAt: packet.createdAt,
      queuedAt: packet.queuedAt,
      finishedAt: packet.finishedAt || null,
      status: packet.status,
      kind: packet.kind || "data",
      size: packet.size,
      label: packet.label || "",
      latency: packet.latency || null,
      ecnMarked: Boolean(packet.ecnMarked)
    };
  }

  function pushEvent(type, message, packet) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type,
      message,
      requestId: packet?.id || null,
      shortId: packet?.id ? `#${packet.id}` : "",
      displayId: packet?.label || (packet?.id ? `#${packet.id}` : ""),
      viewerId: packet?.viewerId || null,
      viewerName: packet?.viewerId ? viewers.get(packet.viewerId)?.name || "Audience" : "",
      latency: packet?.latency || null,
      ecnMarked: Boolean(packet?.ecnMarked),
      ecnEpoch: packet?.ecnEpoch || null,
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
    const bandwidthProfile = currentBandwidthProfile();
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
      bandwidthMode: state.bandwidthMode,
      bandwidthProfile,
      queuePolicy: publicQueuePolicyState(),
      classroomScript: { ...classroomScript },
      algorithm,
      algorithmState: algorithmMetrics,
      ssthresh: algorithmMetrics?.ssthresh || null,
      congestionPhase: algorithmMetrics?.phase || "",
      duplicateAckCount: algorithmMetrics?.duplicateAckCount || 0,
      congestionWindow: state.congestionWindow,
      inFlight: inFlight.slice(-bandwidthProfile.inFlightLimit).map(publicPacket),
      ackFlight: ackFlight.slice(-bandwidthProfile.ackLimit).map(publicPacket),
      queued: queue.slice(0, Math.min(state.queueCapacity, QUEUE_VISUAL_CELL_LIMIT)).map(publicPacket),
      delivered: delivered.filter((packet) => now - packet.finishedAt < 2600).slice(-bandwidthProfile.deliveredLimit).map(publicPacket),
      dropped: dropped.slice(-bandwidthProfile.droppedLimit).map(publicPacket),
      events: events.slice(0, bandwidthProfile.eventLimit)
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

  function applyEcnCongestionSignal(packet) {
    if (!algorithmRuntime) return;
    algorithmRuntime.ssthresh = Math.max(2, Math.floor(algorithmRuntime.cwnd / 2));
    algorithmRuntime.cwnd = Math.max(1, algorithmRuntime.ssthresh);
    algorithmRuntime.phase = "congestion-avoidance";
    algorithmRuntime.duplicateAckCount = 0;
    algorithmRuntime.duplicateAckFor = packet.id;
    algorithmRuntime.pendingLoss = null;
    algorithmRuntime.recoveringSeq = null;
    syncCongestionWindow();
    pushEvent(
      "ecn",
      `Immediate ECN signal for #${packet.id}: ssthresh=${algorithmRuntime.ssthresh}, cwnd=${algorithmRuntime.cwnd}`,
      packet
    );
  }

  function sendEcnSignal(packet) {
    if (state.red.ecnSignalActive) return;
    state.red.ecnSignalActive = true;
    state.red.ecnEpoch += 1;
    state.red.ecnSignals += 1;
    packet.ecnEpoch = state.red.ecnEpoch;
    applyEcnCongestionSignal(packet);
    if (typeof onEcnSignal === "function" && packet.viewerId) {
      onEcnSignal({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        type: "ecn",
        ecnEpoch: state.red.ecnEpoch,
        requestId: packet.id,
        shortId: `#${packet.id}`,
        displayId: packet.label || `#${packet.id}`,
        viewerId: packet.viewerId,
        viewerName: viewers.get(packet.viewerId)?.name || "Audience",
        message: `ECN signal for #${packet.id}: reduce cwnd once for this congestion episode`,
        time: Date.now()
      });
    }
  }

  function setRenoRuntime(updates) {
    if (!algorithmRuntime) return;
    Object.assign(algorithmRuntime, updates);
    syncCongestionWindow();
    broadcast();
  }

  function removePacketFromCollections(packet) {
    [inFlight, ackFlight, queue, delivered, dropped].forEach((collection) => {
      const index = collection.findIndex((item) => item.id === packet.id);
      if (index >= 0) collection.splice(index, 1);
    });
  }

  function pushAckFlight(sourcePacket, label, message) {
    const ack = {
      id: `ack-${sourcePacket.id}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      viewerId: sourcePacket.viewerId || null,
      size: 1,
      label,
      createdAt: Date.now(),
      status: "ack",
      kind: "ack",
      sourcePacketId: sourcePacket.id,
      sourceShortId: `#${sourcePacket.id}`
    };
    ackFlight.push(ack);
    pushEvent("ack", message || `${label} returns to sender`, ack);
    setTimeout(() => {
      const index = ackFlight.findIndex((item) => item.id === ack.id);
      if (index >= 0) {
        ackFlight.splice(index, 1);
        broadcast();
      }
    }, Math.max(1700, state.propagationDelay * 1.2));
  }

  function createClassroomPacket(key, label) {
    const existing = classroomPackets.get(key);
    if (existing) return existing;
    const packet = {
      id: ++state.nextRequestId,
      viewerId: null,
      size: 1,
      label,
      createdAt: Date.now(),
      status: "demo",
      classroom: true,
      holdInQueue: true
    };
    classroomPackets.set(key, packet);
    return packet;
  }

  function putClassroomInFlight(packet, message) {
    removePacketFromCollections(packet);
    packet.status = "in-flight";
    packet.createdAt = Date.now();
    packet.finishedAt = null;
    packet.latency = null;
    inFlight.push(packet);
    pushEvent("req", message, packet);
  }

  function queueClassroomPacket(packet, message) {
    removePacketFromCollections(packet);
    packet.status = "queued";
    packet.queuedAt = Date.now();
    packet.finishedAt = null;
    packet.holdInQueue = true;
    queue.push(packet);
    pushEvent("queued", message, packet);
  }

  function deliverClassroomPacket(packet, message) {
    removePacketFromCollections(packet);
    packet.status = "delivered";
    packet.finishedAt = Date.now();
    packet.latency = Math.round(state.baseLatency + state.propagationDelay * 0.12);
    delivered.push(packet);
    pushEvent("delivered", message, packet);
    pushAckFlight(packet, `ACK ${packet.label}`, `ACK for ${packet.label} returns to users.`);
  }

  function dropClassroomPacket(packet, message) {
    removePacketFromCollections(packet);
    packet.status = "dropped";
    packet.finishedAt = Date.now();
    dropped.push(packet);
    pushEvent("dropped", message, packet);
  }

  function simulateRenoFastRetransmit(viewerId) {
    const viewer = viewers.get(viewerId);
    const packet = {
      id: ++state.nextRequestId,
      viewerId: viewerId || null,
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

      const admission = decideQueueAdmission(packet);

      if (admission.action === "drop") {
        packet.status = "dropped";
        packet.finishedAt = Date.now();
        dropped.push(packet);
        viewer.dropped += 1;
        pushEvent("dropped", admission.message, packet);
        applyAlgorithmEffects(
          typeof currentAlgorithm().onPacketDropped === "function"
            ? currentAlgorithm().onPacketDropped({ packet, algorithmState: algorithmRuntime, state: snapshot() })
            : null,
          packet
        );
      } else {
        if (admission.action === "mark") {
          packet.ecnMarked = true;
          pushEvent("aqm-mark", admission.message, packet);
          sendEcnSignal(packet);
        }
        packet.status = "queued";
        packet.queuedAt = Date.now();
        queue.push(packet);
        pushEvent("queued", packet.ecnMarked ? `Queued with ECN mark at depth ${queue.length}` : `Queued at depth ${queue.length}`, packet);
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

    pushEvent("delivered", packet.ecnMarked ? `Delivered with ECN mark in ${latency}ms` : `Delivered in ${latency}ms`, packet);
    pushAckFlight(
      packet,
      packet.ecnMarked ? `ECE ${packet.id}` : `ACK ${packet.id}`,
      packet.ecnMarked ? `ECE marker for #${packet.id} returns; control signal already sent.` : `ACK for #${packet.id} returns to sender.`
    );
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
      const packetIndex = queue.findIndex((item) => !item.holdInQueue);
      const packet = packetIndex >= 0 ? queue.splice(packetIndex, 1)[0] : null;
      if (!packet) break;
      setTimeout(() => completePacket(packet), state.propagationDelay * 0.24 + Math.random() * 220);
    }
    syncCongestionWindow();
    refreshEcnSignalGate();
    broadcast();
  }

  function reset() {
    queue.splice(0, queue.length);
    inFlight.splice(0, inFlight.length);
    ackFlight.splice(0, ackFlight.length);
    delivered.splice(0, delivered.length);
    dropped.splice(0, dropped.length);
    events.splice(0, events.length);
    state.startedAt = Date.now();
    state.totalRequests = 0;
    state.requestsInWindow = [];
    state.nextRequestId = 4800;
    classroomPackets.clear();
    resetRedRuntime();
    Object.assign(classroomScript, {
      active: false,
      stepIndex: 0,
      title: "Ready",
      detail: "Start the Reno walkthrough when the class is ready.",
      status: "idle"
    });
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

  function updateClassroomStep(title, detail, status = "running") {
    classroomScript.title = title;
    classroomScript.detail = detail;
    classroomScript.status = status;
    pushEvent("lesson", `${title}: ${detail}`);
    broadcast();
  }

  function startClassroomWalkthrough() {
    reset();
    state.paused = false;
    state.algorithmId = "tcpReno";
    Object.assign(state, presets.moderate);
    resetAlgorithmRuntime();
    Object.assign(classroomScript, {
      active: true,
      stepIndex: 0,
      totalSteps: 7,
      title: "Ready",
      detail: "Click Next Step to begin slow start.",
      status: "running"
    });
    pushEvent("lesson", "Walkthrough ready: advance one step at a time.");
    pushEvent("algorithm", `Algorithm selected: ${currentAlgorithm().name}`);
    pushEvent("preset", `Network preset: ${state.presetName}`);
    broadcast();
  }

  function advanceClassroomWalkthrough() {
    if (!classroomScript.active) {
      startClassroomWalkthrough();
      return;
    }

    const packetM1 = createClassroomPacket("m1", "M1");
    const packetM2 = createClassroomPacket("m2", "M2");
    const packetM3 = createClassroomPacket("m3", "M3");
    const packetM3Rtx = createClassroomPacket("m3-rtx", "M3 RTX");
    const startCwnd = Math.max(12, Math.round(Number(state.congestionWindow || 12)));
    const nextSsthresh = Math.max(2, Math.floor(startCwnd / 2));
    const steps = [
      () => {
        setRenoRuntime({
          cwnd: 1,
          ssthresh: algorithmRuntime?.ssthresh || 64,
          phase: "slow-start",
          duplicateAckCount: 0,
          duplicateAckFor: 0
        });
        putClassroomInFlight(packetM1, "M1 leaves the sender and enters the link.");
        updateClassroomStep("1/7 Slow Start", "M1 is visible in-flight; cwnd starts at 1 MSS.");
      },
      () => {
        setRenoRuntime({
          cwnd: 8,
          phase: "slow-start",
          duplicateAckCount: 0
        });
        queueClassroomPacket(packetM1, "M1 reaches the bottleneck queue.");
        putClassroomInFlight(packetM2, "M2 leaves the sender as ACK clocking opens the window.");
        updateClassroomStep("2/7 ACK Clocking", "M1 enters the queue, and M2 can now move in-flight.");
      },
      () => {
        setRenoRuntime({
          cwnd: 12,
          ssthresh: 12,
          phase: "congestion-avoidance",
          duplicateAckCount: 0
        });
        deliverClassroomPacket(packetM1, "M1 is delivered; the queue releases one packet.");
        queueClassroomPacket(packetM2, "M2 reaches the bottleneck queue.");
        putClassroomInFlight(packetM3, "M3 is sent while Reno enters congestion avoidance.");
        updateClassroomStep("3/7 Congestion Avoidance", "M1 is delivered, M2 waits in queue, and M3 is in-flight.");
      },
      () => {
        setRenoRuntime({
          cwnd: startCwnd,
          ssthresh: algorithmRuntime?.ssthresh || 64,
          phase: "congestion-avoidance",
          duplicateAckCount: 0,
          duplicateAckFor: 2
        });
        dropClassroomPacket(packetM3, "M3 is dropped before reaching the queue.");
        pushEvent("loss", "M3 is lost; receiver keeps ACKing M2.", packetM3);
        updateClassroomStep("4/7 Loss Signal", "M3 disappears before the queue, so the receiver repeats ACK M2.");
      },
      () => {
        setRenoRuntime({ duplicateAckCount: 1, duplicateAckFor: 2 });
        deliverClassroomPacket(packetM2, "M2 is delivered; the receiver still cannot ACK past missing M3.");
        pushAckFlight(packetM3, "ACK M2", "Duplicate ACK M2 returns to users (1/3).");
        pushEvent("dup-ack", "Duplicate ACK for M2 (1/3)", packetM3);
        updateClassroomStep("5/7 Duplicate ACKs", "M2 is delivered, but missing M3 keeps the ACK stuck at M2.");
      },
      () => {
        setRenoRuntime({ duplicateAckCount: 2, duplicateAckFor: 2 });
        pushAckFlight(packetM3, "ACK M2", "Duplicate ACK M2 returns to users (2/3).");
        pushEvent("dup-ack", "Duplicate ACK for M2 (2/3)", packetM3);
        updateClassroomStep("6/7 Waiting for Proof", "Reno waits for three duplicate ACKs before fast retransmit.");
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
        putClassroomInFlight(packetM3Rtx, "Retransmitted M3 leaves the sender.");
        queueClassroomPacket(packetM3Rtx, "Retransmitted M3 reaches the bottleneck queue.");
        pushAckFlight(packetM3, "ACK M2", "Duplicate ACK M2 returns to users (3/3).");
        pushEvent("dup-ack", "Duplicate ACK for M2 (3/3)", packetM3);
        pushEvent("fast-retransmit", `Fast retransmit M3: ssthresh=${nextSsthresh}, cwnd=${nextSsthresh + 3}`, packetM3Rtx);
        updateClassroomStep("7/7 Fast Retransmit", "A new M3 RTX packet appears and enters the queue.", "complete");
      }
    ];

    const step = steps[classroomScript.stepIndex];
    if (!step) {
      startClassroomWalkthrough();
      return;
    }

    classroomScript.stepIndex += 1;
    step();
    if (classroomScript.stepIndex >= steps.length) {
      classroomScript.active = false;
    }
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
    if (type === "bandwidth") {
      const mode = bandwidthProfiles[action.value] ? String(action.value) : "smooth";
      state.bandwidthMode = mode;
      pushEvent("bandwidth", `Bandwidth mode: ${bandwidthProfiles[mode].name}`);
    }
    if (type === "queue-policy") {
      const policy = action.value === "red" ? "red" : "dropTail";
      state.queuePolicy = policy;
      resetRedRuntime();
      pushEvent("aqm", `Queue policy: ${publicQueuePolicyState().name}`);
    }
    if (type === "aqm") {
      state.queuePolicy = action.value ? "red" : "dropTail";
      resetRedRuntime();
      pushEvent("aqm", `AQM/RED ${state.queuePolicy === "red" ? "enabled" : "disabled"}`);
    }
    if (type === "walkthrough") {
      startClassroomWalkthrough();
      return;
    }
    if (type === "walkthrough-next") {
      advanceClassroomWalkthrough();
      return;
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
    startClassroomWalkthrough,
    advanceClassroomWalkthrough,
    snapshot
  };
}

module.exports = {
  createCongestionSimulator
};
