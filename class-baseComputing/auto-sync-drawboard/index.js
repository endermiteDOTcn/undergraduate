
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT || 4268);
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'endermite';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'JavaScript515114';
const ADMIN_COOKIE_NAME = 'drawboard_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_STROKES = 5000;

const app = express();
const server = createServer(app);
const io = new Server(server, {
  transports: ['websocket', 'polling'],
});

const __dirname = dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: '5mb' }));
app.use('/public', express.static(join(__dirname, 'public')));

const adminSessions = new Map();
const connectedUsers = new Map();
const longPollWaiters = new Set();

const boardState = {
  strokes: [],
  revision: 0,
  eventRevision: 0,
  events: [],
  config: {
    transport: 'websocket',
    pollingInterval: 1200,
    syncStrategy: 'operation',
    conflictStrategy: 'none',
  },
  lock: {
    enabled: false,
    holderActorId: null,
    holderName: null,
  },
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function parseCookieHeader(cookieHeader = '') {
  const parsed = {};
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [rawKey, ...rawValue] = part.trim().split('=');
    if (!rawKey) {
      continue;
    }
    parsed[rawKey] = decodeURIComponent(rawValue.join('=') || '');
  }
  return parsed;
}

function sanitizeName(name, fallback = 'Guest') {
  const text = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (!text) {
    return fallback;
  }
  return text.slice(0, 24);
}

function getAdminSessionByToken(token) {
  if (!token) {
    return null;
  }
  const session = adminSessions.get(token);
  if (!session) {
    return null;
  }
  if (session.expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return null;
  }
  return session;
}

function getAdminSessionFromCookieHeader(cookieHeader = '') {
  const cookies = parseCookieHeader(cookieHeader);
  const token = cookies[ADMIN_COOKIE_NAME];
  const session = getAdminSessionByToken(token);
  if (!session) {
    return null;
  }

  return {
    token,
    ...session,
  };
}

function getAdminSessionFromRequest(req) {
  return getAdminSessionFromCookieHeader(req.headers.cookie || '');
}

function createAdminSession(username) {
  const token = randomUUID();
  adminSessions.set(token, {
    username,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function setAdminCookie(res, token) {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`,
  );
}

function clearAdminCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}

function requireAdmin(req, res, next) {
  const session = getAdminSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({
      ok: false,
      message: 'Admin login required.',
    });
  }
  req.admin = session;
  return next();
}

function normalizeTransport(value) {
  if (value === 'rest' || value === 'long-poll') {
    return value;
  }
  return 'websocket';
}

function normalizeSyncStrategy(value) {
  return value === 'state' ? 'state' : 'operation';
}

function normalizeConflictStrategy(value) {
  if (value === 'lock' || value === 'ot' || value === 'crdt') {
    return value;
  }
  return 'none';
}

function normalizePoint(rawPoint) {
  if (!rawPoint || typeof rawPoint !== 'object') {
    return null;
  }
  const x = Number(rawPoint.x);
  const y = Number(rawPoint.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return {
    x: clamp(x, 0, 6000),
    y: clamp(y, 0, 6000),
    t: Number.isFinite(Number(rawPoint.t)) ? Number(rawPoint.t) : Date.now(),
  };
}

function normalizeStroke(rawStroke, user) {
  if (!rawStroke || typeof rawStroke !== 'object') {
    return null;
  }

  const points = Array.isArray(rawStroke.points)
    ? rawStroke.points.map(normalizePoint).filter(Boolean).slice(0, 3000)
    : [];

  if (!points.length) {
    return null;
  }

  const mode = rawStroke.mode === 'eraser' ? 'eraser' : 'pen';
  const size = clamp(Number(rawStroke.size) || 4, 1, 48);

  let color = '#0EA5E9';
  if (typeof rawStroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawStroke.color)) {
    color = rawStroke.color.toUpperCase();
  }

  return {
    id: typeof rawStroke.id === 'string' && rawStroke.id ? rawStroke.id : randomUUID(),
    crdtId: typeof rawStroke.crdtId === 'string' ? rawStroke.crdtId.slice(0, 80) : null,
    insertIndex: Number.isFinite(Number(rawStroke.insertIndex))
      ? Math.max(Math.floor(Number(rawStroke.insertIndex)), 0)
      : null,
    baseRevision: Math.max(Number(rawStroke.baseRevision) || 0, 0),
    mode,
    color,
    size,
    points,
    actorId: user.actorId,
    actorName: user.name,
    actorKey: `${user.actorId}:${user.name}`,
    at: new Date().toISOString(),
  };
}

function normalizeStrokes(rawStrokes, user) {
  const list = Array.isArray(rawStrokes) ? rawStrokes : [];
  const result = [];
  for (const item of list) {
    const stroke = normalizeStroke(item, user);
    if (stroke) {
      result.push(stroke);
    }
    if (result.length >= MAX_STROKES) {
      break;
    }
  }
  return result;
}

function getLockSnapshot() {
  return {
    enabled: boardState.lock.enabled,
    holderActorId: boardState.lock.holderActorId,
    holderName: boardState.lock.holderName,
  };
}

function getConfigSnapshot() {
  return {
    transport: boardState.config.transport,
    pollingInterval: boardState.config.pollingInterval,
    syncStrategy: boardState.config.syncStrategy,
    conflictStrategy: boardState.config.conflictStrategy,
  };
}

function getBoardSnapshot() {
  return {
    revision: boardState.revision,
    eventRevision: boardState.eventRevision,
    strokes: boardState.strokes,
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
  };
}

function getPresenceSnapshot() {
  const users = [...connectedUsers.values()]
    .map((user) => ({
      actorId: user.actorId,
      name: user.name,
      role: user.role,
    }))
    .sort((a, b) => {
      if (a.role !== b.role) {
        return a.role === 'admin' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

  return {
    total: users.length,
    users,
  };
}

function getEventsSince(sinceEventRevision) {
  return boardState.events.filter((event) => event.eventRevision > sinceEventRevision);
}
function flushLongPollWaiters() {
  const waiters = [...longPollWaiters];
  for (const waiter of waiters) {
    const events = getEventsSince(waiter.since);
    if (!events.length) {
      continue;
    }
    clearTimeout(waiter.timer);
    longPollWaiters.delete(waiter);
    waiter.res.json({
      ok: true,
      events,
      eventRevision: boardState.eventRevision,
      revision: boardState.revision,
      config: getConfigSnapshot(),
      lock: getLockSnapshot(),
      from: 'event',
    });
  }
}

function emitBoardEvent(event) {
  boardState.eventRevision += 1;
  const normalized = {
    ...event,
    eventRevision: boardState.eventRevision,
    revision: boardState.revision,
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
    at: new Date().toISOString(),
  };

  boardState.events.push(normalized);
  if (boardState.events.length > 600) {
    boardState.events.splice(0, boardState.events.length - 600);
  }

  io.emit('board:event', normalized);
  flushLongPollWaiters();
}

function broadcastPresence() {
  io.emit('presence:update', getPresenceSnapshot());
}

function broadcastConfig() {
  io.emit('demo:config', {
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
  });
}

function releaseLock() {
  boardState.lock.holderActorId = null;
  boardState.lock.holderName = null;
  io.emit('lock:update', getLockSnapshot());
}

function setLockEnabled(enabled) {
  boardState.lock.enabled = Boolean(enabled);
  if (!boardState.lock.enabled) {
    boardState.lock.holderActorId = null;
    boardState.lock.holderName = null;
  }
  io.emit('lock:update', getLockSnapshot());
}

function lockDenied(user) {
  if (!boardState.lock.enabled) {
    return false;
  }
  if (!boardState.lock.holderActorId) {
    return false;
  }
  return boardState.lock.holderActorId !== user.actorId;
}

function applyConfig(partialConfig = {}) {
  if (partialConfig.transport != null) {
    boardState.config.transport = normalizeTransport(partialConfig.transport);
  }
  if (partialConfig.syncStrategy != null) {
    boardState.config.syncStrategy = normalizeSyncStrategy(partialConfig.syncStrategy);
  }
  if (partialConfig.conflictStrategy != null) {
    boardState.config.conflictStrategy = normalizeConflictStrategy(partialConfig.conflictStrategy);
  }
  if (partialConfig.pollingInterval != null) {
    boardState.config.pollingInterval = clamp(Number(partialConfig.pollingInterval) || 1200, 200, 6000);
  }

  if (boardState.config.conflictStrategy === 'lock') {
    setLockEnabled(true);
  } else {
    setLockEnabled(false);
  }

  broadcastConfig();
}

function compareActorKey(a, b) {
  const actorOrder = a.actorKey.localeCompare(b.actorKey);
  if (actorOrder !== 0) {
    return actorOrder;
  }
  return a.id.localeCompare(b.id);
}
function compareCrdtKey(a, b) {
  const aId = a.crdtId || `${a.actorId}:${a.id}`;
  const bId = b.crdtId || `${b.actorId}:${b.id}`;
  const keyOrder = aId.localeCompare(bId);
  if (keyOrder !== 0) {
    return keyOrder;
  }
  return compareActorKey(a, b);
}

function insertStrokeByConflict(stroke) {
  const strategy = boardState.config.conflictStrategy;
  const hasExplicitInsertIndex = stroke.insertIndex != null && Number.isFinite(Number(stroke.insertIndex));
  const requestedIndex = hasExplicitInsertIndex
    ? Math.max(Math.floor(Number(stroke.insertIndex)), 0)
    : boardState.strokes.length;
  stroke.insertIndex = requestedIndex;

  if (!hasExplicitInsertIndex) {
    if (strategy === 'crdt') {
      const crdtId = stroke.crdtId || `${stroke.actorId}:${stroke.id}`;
      if (boardState.strokes.some((item) => (item.crdtId || `${item.actorId}:${item.id}`) === crdtId)) {
        return {
          index: null,
          conflictDetected: false,
          competitors: [],
          strategy,
          requestedIndex,
        };
      }
      stroke.crdtId = crdtId;
    }
    if (strategy === 'ot') {
      stroke.ot = {
        requestedIndex,
        transformedIndex: requestedIndex,
        appliedIndex: requestedIndex,
        transformed: false,
      };
    }

    boardState.strokes.push(stroke);
    return {
      index: boardState.strokes.length - 1,
      conflictDetected: false,
      competitors: [],
      strategy,
      requestedIndex,
      resolution: {
        strategy,
        requestedIndex,
      },
    };
  }

  const competitors = boardState.strokes.filter(
    (item) =>
      item.baseRevision === stroke.baseRevision
      && Number(item.insertIndex ?? boardState.strokes.length) === requestedIndex,
  );
  const conflictDetected = competitors.length > 0 && (strategy === 'ot' || strategy === 'crdt');

  if (strategy === 'ot') {
    const transformedBy = competitors.length;
    const transformedIndex = requestedIndex + transformedBy;
    const appliedIndex = clamp(transformedIndex, 0, boardState.strokes.length);
    stroke.ot = {
      requestedIndex,
      transformedIndex,
      appliedIndex,
      transformed: transformedBy > 0,
    };

    boardState.strokes.splice(appliedIndex, 0, stroke);
    return {
      index: appliedIndex,
      conflictDetected,
      competitors,
      strategy,
      requestedIndex,
      resolution: {
        strategy: 'ot',
        requestedIndex,
        transformedBy,
        transformedIndex,
        appliedIndex,
      },
    };
  }

  if (strategy === 'crdt') {
    const crdtId = stroke.crdtId || `${stroke.actorId}:${stroke.id}`;
    if (boardState.strokes.some((item) => (item.crdtId || `${item.actorId}:${item.id}`) === crdtId)) {
      return {
        index: null,
        conflictDetected,
        competitors,
        strategy,
        requestedIndex,
      };
    }

    stroke.crdtId = crdtId;
    const orderedGroup = [...competitors, stroke].sort(compareCrdtKey);

    const competitorIds = new Set(competitors.map((item) => item.id));
    boardState.strokes = boardState.strokes.filter((item) => !competitorIds.has(item.id));
    const anchor = clamp(requestedIndex, 0, boardState.strokes.length);
    boardState.strokes.splice(anchor, 0, ...orderedGroup);

    return {
      index: boardState.strokes.findIndex((item) => item.id === stroke.id),
      conflictDetected,
      competitors,
      strategy,
      requestedIndex,
      resolution: {
        strategy: 'crdt',
        requestedIndex,
        order: orderedGroup.map((item) => ({
          id: item.id,
          crdtId: item.crdtId || `${item.actorId}:${item.id}`,
        })),
      },
    };
  }

  boardState.strokes.push(stroke);
  return {
    index: boardState.strokes.length - 1,
    conflictDetected,
    competitors,
    strategy,
    requestedIndex,
    resolution: {
      strategy: 'none',
      requestedIndex,
    },
  };
}

function applyOperationStroke(rawStroke, user) {
  if (lockDenied(user)) {
    return {
      ok: false,
      message: `Locked by ${boardState.lock.holderName || 'another user'}.`,
    };
  }

  const stroke = normalizeStroke(rawStroke, user);
  if (!stroke) {
    return {
      ok: false,
      message: 'Invalid stroke.',
    };
  }

  console.log(`[recv] op:add id=${stroke.id} actor=${stroke.actorId}`);

  const insertResult = insertStrokeByConflict(stroke);
  if (insertResult.index == null) {
    return {
      ok: false,
      message: 'Duplicate CRDT stroke id.',
    };
  }

  if (insertResult.conflictDetected) {
    const peerIds = insertResult.competitors.map((item) => item.id).join(', ');
    console.warn(`[conflict] strategy=${boardState.config.conflictStrategy} incoming=${stroke.id} peers=${peerIds || '-'}`);

    if (insertResult.resolution?.strategy === 'ot') {
      const resolved = boardState.strokes
        .map((item, idx) => ({ item, idx }))
        .filter((entry) => entry.item.baseRevision === stroke.baseRevision)
        .map((entry) => {
          const requested = Number(entry.item.ot?.requestedIndex ?? entry.item.insertIndex ?? 0);
          const transformed = Number(entry.item.ot?.transformedIndex ?? entry.idx);
          return `${entry.item.id}(insert=${requested}->${transformed})@${entry.idx}`;
        })
        .join(', ');

      console.warn(
        `[resolve] ot baseRevision=${stroke.baseRevision} target=${insertResult.requestedIndex} transformedBy=${insertResult.resolution.transformedBy} transformed=${insertResult.resolution.transformedIndex} applied=${insertResult.resolution.appliedIndex}`,
      );
      console.warn(`[resolve] ot-order ${resolved}`);
    } else if (insertResult.resolution?.strategy === 'crdt') {
      const resolved = (insertResult.resolution.order || [])
        .map((entry) => `${entry.id}#${entry.crdtId}`)
        .join(', ');
      console.warn(
        `[resolve] crdt baseRevision=${stroke.baseRevision} target=${insertResult.requestedIndex} orderBy=crdtId final=${resolved}`,
      );
    }
  }

  boardState.revision += 1;

  emitBoardEvent({
    type: 'stroke:add',
    stroke,
    index: insertResult.index,
  });

  return {
    ok: true,
    insertedIndex: insertResult.index,
    strokeId: stroke.id,
    actorId: stroke.actorId,
    conflict: insertResult.conflictDetected ? insertResult.resolution : null,
    snapshot: getBoardSnapshot(),
  };
}

function applyStateStrokes(rawStrokes, user) {
  if (lockDenied(user)) {
    return {
      ok: false,
      message: `Locked by ${boardState.lock.holderName || 'another user'}.`,
    };
  }

  const strokes = normalizeStrokes(rawStrokes, user);
  boardState.strokes = strokes;
  boardState.revision += 1;

  emitBoardEvent({
    type: 'state:set',
    strokes: boardState.strokes,
  });

  return {
    ok: true,
    snapshot: getBoardSnapshot(),
  };
}

app.get('/', (req, res) => {
  res.sendFile(join(__dirname, 'index.html'));
});

app.get('/api/session', (req, res) => {
  const adminSession = getAdminSessionFromRequest(req);
  return res.json({
    ok: true,
    role: adminSession ? 'admin' : 'guest',
    username: adminSession?.username || null,
    defaults: {
      adminUsername: ADMIN_USERNAME,
    },
  });
});

app.post('/api/admin/login', (req, res) => {
  const username = sanitizeName(req.body?.username, '');
  const password = String(req.body?.password ?? '');

  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
    return res.status(401).json({
      ok: false,
      message: 'Wrong admin credentials.',
    });
  }

  const token = createAdminSession(username);
  setAdminCookie(res, token);

  return res.json({
    ok: true,
    role: 'admin',
    username,
  });
});

app.post('/api/admin/logout', (req, res) => {
  const session = getAdminSessionFromRequest(req);
  if (session) {
    adminSessions.delete(session.token);
  }
  clearAdminCookie(res);

  return res.json({ ok: true });
});

app.get('/api/bootstrap', (req, res) => {
  const adminSession = getAdminSessionFromRequest(req);

  return res.json({
    ok: true,
    me: {
      role: adminSession ? 'admin' : 'guest',
      username: adminSession?.username || null,
    },
    board: getBoardSnapshot(),
    presence: getPresenceSnapshot(),
  });
});

app.post('/api/demo/config', requireAdmin, (req, res) => {
  applyConfig(req.body || {});

  return res.json({
    ok: true,
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
  });
});
app.get('/api/board/poll', (req, res) => {
  const since = Math.max(Number(req.query?.since) || 0, 0);

  return res.json({
    ok: true,
    events: getEventsSince(since),
    eventRevision: boardState.eventRevision,
    revision: boardState.revision,
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
    from: 'poll',
  });
});

app.get('/api/board/long-poll', (req, res) => {
  const since = Math.max(Number(req.query?.since) || 0, 0);
  const timeout = clamp(Number(req.query?.timeout) || 25000, 3000, 30000);

  const immediate = getEventsSince(since);
  if (immediate.length) {
    return res.json({
      ok: true,
      events: immediate,
      eventRevision: boardState.eventRevision,
      revision: boardState.revision,
      config: getConfigSnapshot(),
      lock: getLockSnapshot(),
      from: 'immediate',
    });
  }

  const waiter = {
    since,
    res,
    timer: setTimeout(() => {
      longPollWaiters.delete(waiter);
      if (!res.headersSent) {
        res.json({
          ok: true,
          events: [],
          eventRevision: boardState.eventRevision,
          revision: boardState.revision,
          config: getConfigSnapshot(),
          lock: getLockSnapshot(),
          from: 'timeout',
        });
      }
    }, timeout),
  };

  longPollWaiters.add(waiter);
  req.on('close', () => {
    clearTimeout(waiter.timer);
    longPollWaiters.delete(waiter);
  });

  return undefined;
});

app.post('/api/board/op', (req, res) => {
  const user = {
    actorId: sanitizeName(req.body?.user?.actorId, 'anonymous'),
    name: sanitizeName(req.body?.user?.name, 'Guest'),
  };

  const result = applyOperationStroke(req.body?.stroke, user);
  if (!result.ok) {
    return res.status(400).json(result);
  }

  return res.json(result);
});

app.post('/api/board/state', (req, res) => {
  const user = {
    actorId: sanitizeName(req.body?.user?.actorId, 'anonymous'),
    name: sanitizeName(req.body?.user?.name, 'Guest'),
  };

  const result = applyStateStrokes(req.body?.strokes, user);
  if (!result.ok) {
    return res.status(400).json(result);
  }

  return res.json(result);
});

app.post('/api/board/clear', requireAdmin, (req, res) => {
  boardState.strokes = [];
  boardState.revision += 1;

  emitBoardEvent({
    type: 'clear',
  });

  return res.json({
    ok: true,
    snapshot: getBoardSnapshot(),
  });
});

io.on('connection', (socket) => {
  const adminSession = getAdminSessionFromCookieHeader(socket.handshake.headers.cookie || '');

  const actorId = sanitizeName(socket.handshake.auth?.actorId, socket.id);
  const name = sanitizeName(socket.handshake.auth?.name, adminSession?.username || `Guest-${socket.id.slice(0, 4)}`);

  const user = {
    socketId: socket.id,
    actorId,
    name,
    role: adminSession ? 'admin' : 'guest',
  };

  socket.data.user = user;
  connectedUsers.set(socket.id, user);

  socket.emit('board:snapshot', getBoardSnapshot());
  socket.emit('demo:config', {
    config: getConfigSnapshot(),
    lock: getLockSnapshot(),
  });

  broadcastPresence();

  socket.on('presence:set-name', (rawName, ack = () => {}) => {
    user.name = sanitizeName(rawName, user.name);

    if (boardState.lock.holderActorId === user.actorId) {
      boardState.lock.holderName = user.name;
      io.emit('lock:update', getLockSnapshot());
    }

    connectedUsers.set(socket.id, user);
    broadcastPresence();
    ack({ ok: true, name: user.name });
  });

  socket.on('board:op:add', (payload, ack = () => {}) => {
    if (boardState.config.transport !== 'websocket') {
      ack({ ok: false, message: 'Current transport is REST.' });
      return;
    }
    if (boardState.config.syncStrategy !== 'operation') {
      ack({ ok: false, message: 'Current sync strategy is State.' });
      return;
    }

    const result = applyOperationStroke(payload?.stroke, user);
    ack(result);
  });

  socket.on('board:state:set', (payload, ack = () => {}) => {
    if (boardState.config.transport !== 'websocket') {
      ack({ ok: false, message: 'Current transport is REST.' });
      return;
    }
    if (boardState.config.syncStrategy !== 'state') {
      ack({ ok: false, message: 'Current sync strategy is Operation.' });
      return;
    }

    const result = applyStateStrokes(payload?.strokes, user);
    ack(result);
  });

  socket.on('board:clear', (ack = () => {}) => {
    if (user.role !== 'admin') {
      ack({ ok: false, message: 'Only admin can clear board.' });
      return;
    }

    boardState.strokes = [];
    boardState.revision += 1;
    emitBoardEvent({ type: 'clear' });
    ack({ ok: true });
  });

  socket.on('lock:acquire', (ack = () => {}) => {
    if (!boardState.lock.enabled) {
      ack({ ok: false, message: 'Lock is disabled.' });
      return;
    }

    if (!boardState.lock.holderActorId || boardState.lock.holderActorId === user.actorId) {
      boardState.lock.holderActorId = user.actorId;
      boardState.lock.holderName = user.name;
      io.emit('lock:update', getLockSnapshot());
      ack({ ok: true, lock: getLockSnapshot() });
      return;
    }

    ack({
      ok: false,
      message: `Locked by ${boardState.lock.holderName || 'another user'}.`,
      lock: getLockSnapshot(),
    });
  });

  socket.on('lock:release', (ack = () => {}) => {
    const isHolder = boardState.lock.holderActorId === user.actorId;
    const isAdmin = user.role === 'admin';

    if (!isHolder && !isAdmin) {
      ack({ ok: false, message: 'Only lock holder or admin can release.' });
      return;
    }

    releaseLock();
    ack({ ok: true, lock: getLockSnapshot() });
  });

  socket.on('disconnect', () => {
    connectedUsers.delete(socket.id);

    if (boardState.lock.holderActorId === user.actorId) {
      releaseLock();
    }

    broadcastPresence();
  });
});

server.listen(PORT, () => {
  console.log(`server running at http://localhost:${PORT}`);
  console.log(`admin username: ${ADMIN_USERNAME}`);
  console.log('set ADMIN_USERNAME / ADMIN_PASSWORD env vars to change admin credentials');
});
