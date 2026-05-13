const RENO_INITIAL_CWND = 1;
const RENO_INITIAL_SSTHRESH = 64;
const RENO_MIN_SSTHRESH = 2;

function clampWindow(value) {
  return Math.max(1, Math.round(value * 100) / 100);
}

function createRenoState() {
  return {
    cwnd: RENO_INITIAL_CWND,
    ssthresh: RENO_INITIAL_SSTHRESH,
    phase: "slow-start",
    duplicateAckCount: 0,
    duplicateAckFor: 0,
    lastAcked: 0,
    pendingLoss: null,
    recoveringSeq: null,
    retransmissions: 0
  };
}

function publicRenoState(runtime) {
  return {
    cwnd: clampWindow(runtime.cwnd),
    ssthresh: runtime.ssthresh,
    phase: runtime.phase,
    duplicateAckCount: runtime.duplicateAckCount,
    duplicateAckFor: runtime.duplicateAckFor || runtime.lastAcked,
    retransmissions: runtime.retransmissions
  };
}

function enterCongestionAvoidance(runtime) {
  runtime.phase = "congestion-avoidance";
  runtime.cwnd = clampWindow(runtime.ssthresh);
  runtime.duplicateAckCount = 0;
  runtime.duplicateAckFor = runtime.lastAcked;
  runtime.pendingLoss = null;
  runtime.recoveringSeq = null;
}

function growRenoWindow(runtime) {
  if (runtime.phase === "slow-start" && runtime.cwnd < runtime.ssthresh) {
    runtime.cwnd = clampWindow(runtime.cwnd + 1);
    if (runtime.cwnd >= runtime.ssthresh) {
      runtime.phase = "congestion-avoidance";
    }
    return;
  }

  runtime.phase = "congestion-avoidance";
  runtime.cwnd = clampWindow(runtime.cwnd + 1 / Math.max(1, runtime.cwnd));
}

const algorithms = {
  demoDropTail: {
    id: "demoDropTail",
    name: "Demo Drop Tail",
    description: "Baseline placeholder: enqueue until the simulated bottleneck is full, then drop new packets.",
    decide({ queueLength, capacity }) {
      return queueLength < capacity ? "queue" : "drop";
    },
    nextWindow({ currentWindow }) {
      return currentWindow;
    }
  },
  tcpReno: {
    id: "tcpReno",
    name: "TCP Reno",
    description: "Slow start, congestion avoidance, fast retransmit, and fast recovery with MSS=1.",
    createState: createRenoState,
    publicState: publicRenoState,
    decide({ queueLength, capacity }) {
      return queueLength < capacity ? "queue" : "drop";
    },
    onPacketDropped({ packet, algorithmState }) {
      if (!algorithmState) {
        return null;
      }

      algorithmState.ssthresh = Math.max(RENO_MIN_SSTHRESH, Math.floor(algorithmState.cwnd / 2));
      algorithmState.cwnd = clampWindow(algorithmState.ssthresh);
      const ackFor = Math.max(0, packet.id - 1);
      algorithmState.pendingLoss = null;
      algorithmState.duplicateAckCount = 0;
      algorithmState.duplicateAckFor = ackFor;
      algorithmState.phase = "congestion-avoidance";

      return {
        events: [
          {
            type: "loss",
            message: `Loss signal for #${packet.id}: ssthresh=${algorithmState.ssthresh}, cwnd=${algorithmState.cwnd}`
          }
        ]
      };
    },
    onPacketAcked({ packet, algorithmState }) {
      if (!algorithmState) return null;
      const effects = { events: [] };
      const pendingLoss = algorithmState.pendingLoss;

      if (pendingLoss && packet.id > pendingLoss.id && !packet.retransmission) {
        algorithmState.duplicateAckCount += 1;
        algorithmState.duplicateAckFor = pendingLoss.ackFor;

        if (algorithmState.phase === "fast-recovery") {
          algorithmState.cwnd = clampWindow(algorithmState.cwnd + 1);
          effects.events.push({
            type: "dup-ack",
            message: `Duplicate ACK #${pendingLoss.ackFor}; inflate cwnd to ${algorithmState.cwnd}`
          });
          return effects;
        }

        effects.events.push({
          type: "dup-ack",
          message: `Duplicate ACK #${pendingLoss.ackFor} (${algorithmState.duplicateAckCount}/3)`
        });

        if (algorithmState.duplicateAckCount >= 3) {
          algorithmState.ssthresh = Math.max(RENO_MIN_SSTHRESH, Math.floor(algorithmState.cwnd / 2));
          algorithmState.cwnd = clampWindow(algorithmState.ssthresh + 3);
          algorithmState.phase = "fast-recovery";
          algorithmState.recoveringSeq = pendingLoss.id;
          algorithmState.retransmissions += 1;
          effects.retransmit = pendingLoss.packet;
          effects.events.push({
            type: "fast-retransmit",
            message: `Three duplicate ACKs: retransmit #${pendingLoss.id}, ssthresh=${algorithmState.ssthresh}, cwnd=${algorithmState.cwnd}`
          });
        }

        return effects;
      }

      if (packet.retransmission && pendingLoss && packet.id === pendingLoss.id) {
        algorithmState.lastAcked = Math.max(algorithmState.lastAcked, packet.id);
        effects.events.push({
          type: "fast-recovery",
          message: `New ACK for #${packet.id}: cwnd=${algorithmState.ssthresh}, enter congestion avoidance`
        });
        enterCongestionAvoidance(algorithmState);
        return effects;
      }

      if (!pendingLoss || packet.id < pendingLoss.id) {
        algorithmState.lastAcked = Math.max(algorithmState.lastAcked, packet.id);
        growRenoWindow(algorithmState);
      }

      return effects.events.length ? effects : null;
    },
    nextWindow({ algorithmState, currentWindow }) {
      return clampWindow(algorithmState?.cwnd || currentWindow);
    }
  },
  placeholder: {
    id: "placeholder",
    name: "Algorithm Slot",
    description: "Replace this module with Reno, CUBIC, BBR, AIMD, or any custom visualization later.",
    decide({ queueLength, capacity }) {
      return queueLength < capacity ? "queue" : "drop";
    },
    nextWindow({ currentWindow }) {
      return currentWindow;
    }
  }
};

function getAlgorithm(id) {
  return algorithms[id] || algorithms.demoDropTail;
}

module.exports = {
  algorithms,
  getAlgorithm
};
