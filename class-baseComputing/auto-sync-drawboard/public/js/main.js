
const STORAGE_ACTOR_ID_KEY = 'drawboard_actor_id_v2';

function createActorId() {
  return `actor-${Math.random().toString(36).slice(2, 10)}`;
}

function getActorId() {
  const cached = localStorage.getItem(STORAGE_ACTOR_ID_KEY);
  if (cached) {
    return cached;
  }
  const next = createActorId();
  localStorage.setItem(STORAGE_ACTOR_ID_KEY, next);
  return next;
}

const actorId = getActorId();

const dom = {
  body: document.body,
  layoutRoot: document.getElementById('layoutRoot'),
  boardInfoText: document.getElementById('boardInfoText'),
  socketStatusText: document.getElementById('socketStatusText'),
  roleBadge: document.getElementById('roleBadge'),
  adminActionBtn: document.getElementById('adminActionBtn'),

  nicknameInput: document.getElementById('nicknameInput'),
  saveNicknameBtn: document.getElementById('saveNicknameBtn'),

  board: document.getElementById('board'),
  canvasBox: document.getElementById('canvasBox'),
  penBtn: document.getElementById('penBtn'),
  eraserBtn: document.getElementById('eraserBtn'),
  colorInput: document.getElementById('colorInput'),
  sizeRange: document.getElementById('sizeRange'),
  sizeValue: document.getElementById('sizeValue'),
  clearBoardBtn: document.getElementById('clearBoardBtn'),
  saveBoardBtn: document.getElementById('saveBoardBtn'),

  transportMode: document.getElementById('transportMode'),
  pollingIntervalRange: document.getElementById('pollingIntervalRange'),
  pollingIntervalValue: document.getElementById('pollingIntervalValue'),
  syncStrategy: document.getElementById('syncStrategy'),
  conflictStrategy: document.getElementById('conflictStrategy'),
  conflictSimulateBtn: document.getElementById('conflictSimulateBtn'),
  lockAcquireBtn: document.getElementById('lockAcquireBtn'),
  lockReleaseBtn: document.getElementById('lockReleaseBtn'),
  lockStatusText: document.getElementById('lockStatusText'),
  conflictProcessText: document.getElementById('conflictProcessText'),

  adminDialog: document.getElementById('adminDialog'),
  adminLoginForm: document.getElementById('adminLoginForm'),
  loginUsername: document.getElementById('loginUsername'),
  loginPassword: document.getElementById('loginPassword'),
  loginError: document.getElementById('loginError'),
  cancelLoginBtn: document.getElementById('cancelLoginBtn'),

  toast: document.getElementById('toast'),
};

const socket = io('/', {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  auth: {
    actorId,
    name: 'Guest',
  },
});

const ctx = dom.board.getContext('2d');

const appState = {
  me: {
    role: 'guest',
    username: null,
    defaultAdminUsername: 'admin',
  },
  socketOnline: false,
  actor: {
    id: actorId,
    name: `Guest-${actorId.slice(-4)}`,
  },
  demo: {
    transport: 'websocket',
    pollingInterval: 1200,
    syncStrategy: 'operation',
    conflictStrategy: 'none',
  },
  board: {
    revision: 0,
    eventRevision: 0,
    strokes: [],
    lock: {
      enabled: false,
      holderActorId: null,
      holderName: null,
    },
  },
  draw: {
    mode: 'pen',
    color: '#3B82F6',
    size: 4,
    crdtCounter: 0,
  },
  pollLoopToken: 0,
};

let isDrawing = false;
let currentStroke = null;
let toastTimer = null;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function isAdmin() {
  return appState.me.role === 'admin';
}

function toast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('visible');
  }, 1900);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};

  if (!response.ok || payload.ok === false) {
    throw new Error(payload.message || `Request failed (${response.status})`);
  }

  return payload;
}

function drawStroke(stroke) {
  if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) {
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.size;

  if (stroke.mode === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color;
  }

  if (stroke.points.length === 1) {
    ctx.beginPath();
    ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = stroke.mode === 'eraser' ? 'rgba(0,0,0,1)' : stroke.color;
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let i = 1; i < stroke.points.length; i += 1) {
    ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

function redrawBoard() {
  const rect = dom.canvasBox.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  for (const stroke of appState.board.strokes) {
    drawStroke(stroke);
  }
  if (currentStroke) {
    drawStroke(currentStroke);
  }
}

function resizeCanvas() {
  const rect = dom.canvasBox.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  dom.board.width = Math.max(1, Math.floor(rect.width * dpr));
  dom.board.height = Math.max(1, Math.floor(rect.height * dpr));
  dom.board.style.width = `${rect.width}px`;
  dom.board.style.height = `${rect.height}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  redrawBoard();
}

function getPoint(event) {
  const rect = dom.board.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
    t: Date.now(),
  };
}

function updateToolbarMeta() {
  dom.sizeValue.textContent = String(appState.draw.size);
  dom.boardInfoText.textContent = `Rev ${appState.board.revision}`;
}

function updateToolButtons() {
  dom.penBtn.classList.toggle('is-active', appState.draw.mode === 'pen');
  dom.eraserBtn.classList.toggle('is-active', appState.draw.mode === 'eraser');
}

function renderLock() {
  const lock = appState.board.lock;
  if (!lock.enabled) {
    dom.lockStatusText.textContent = '锁：关闭';
    return;
  }

  dom.lockStatusText.textContent = lock.holderName
    ? `锁：${lock.holderName}`
    : '锁：开启';
}

function renderConflictProcess(lines) {
  if (!lines || !lines.length) {
    dom.conflictProcessText.textContent = '等待';
    return;
  }
  dom.conflictProcessText.textContent = lines.join('\n');
}

function renderAdmin() {
  dom.body.classList.toggle('is-admin', isAdmin());
  dom.roleBadge.textContent = isAdmin() ? `管理员 ${appState.me.username}` : '访客';
  dom.adminActionBtn.textContent = isAdmin() ? '退出管理员' : '管理员登录';

  document.querySelectorAll('[data-admin-only]').forEach((el) => {
    if (isAdmin()) {
      el.disabled = false;
      el.classList.remove('is-disabled');
      return;
    }
    el.disabled = true;
    el.classList.add('is-disabled');
  });
}

function renderConnection() {
  dom.body.classList.toggle('socket-online', appState.socketOnline);
  dom.socketStatusText.textContent = appState.socketOnline ? '已连接' : '已断开';
}

function renderDemoConfig() {
  dom.transportMode.value = appState.demo.transport;
  dom.pollingIntervalRange.value = String(appState.demo.pollingInterval);
  dom.pollingIntervalValue.textContent = String(appState.demo.pollingInterval);
  dom.syncStrategy.value = appState.demo.syncStrategy;
  dom.conflictStrategy.value = appState.demo.conflictStrategy;
}

function applySnapshot(snapshot) {
  if (!snapshot) {
    return;
  }

  appState.board.revision = Number(snapshot.revision) || 0;
  appState.board.eventRevision = Number(snapshot.eventRevision) || appState.board.eventRevision;
  appState.board.strokes = Array.isArray(snapshot.strokes) ? snapshot.strokes : [];

  if (snapshot.config) {
    appState.demo.transport = snapshot.config.transport || appState.demo.transport;
    appState.demo.pollingInterval = Number(snapshot.config.pollingInterval) || appState.demo.pollingInterval;
    appState.demo.syncStrategy = snapshot.config.syncStrategy || appState.demo.syncStrategy;
    appState.demo.conflictStrategy = snapshot.config.conflictStrategy || appState.demo.conflictStrategy;
  }

  if (snapshot.lock) {
    appState.board.lock = snapshot.lock;
  }

  renderDemoConfig();
  renderLock();
  updateToolbarMeta();
  redrawBoard();
}

function applyBoardEvent(event) {
  if (!event) {
    return;
  }

  appState.board.eventRevision = Math.max(appState.board.eventRevision, Number(event.eventRevision) || 0);
  appState.board.revision = Number(event.revision) || appState.board.revision;

  if (event.config) {
    appState.demo.transport = event.config.transport || appState.demo.transport;
    appState.demo.pollingInterval = Number(event.config.pollingInterval) || appState.demo.pollingInterval;
    appState.demo.syncStrategy = event.config.syncStrategy || appState.demo.syncStrategy;
    appState.demo.conflictStrategy = event.config.conflictStrategy || appState.demo.conflictStrategy;
  }

  if (event.lock) {
    appState.board.lock = event.lock;
  }

  if (event.type === 'clear') {
    appState.board.strokes = [];
  } else if (event.type === 'state:set') {
    appState.board.strokes = Array.isArray(event.strokes) ? event.strokes : [];
  } else if (event.type === 'stroke:add') {
    const stroke = event.stroke;
    const index = Math.max(Number(event.index) || 0, 0);
    if (stroke) {
      const next = appState.board.strokes.filter((item) => item.id !== stroke.id);
      const targetIndex = clamp(index, 0, next.length);
      next.splice(targetIndex, 0, stroke);
      appState.board.strokes = next;
    }
  }

  renderDemoConfig();
  renderLock();
  updateToolbarMeta();
  redrawBoard();
}
function getUserPayload() {
  return {
    actorId: appState.actor.id,
    name: appState.actor.name,
  };
}

function buildStrokePayload(stroke) {
  const payload = {
    ...stroke,
    baseRevision: appState.board.revision,
  };

  if (appState.demo.conflictStrategy === 'crdt') {
    appState.draw.crdtCounter += 1;
    payload.crdtId = `${appState.actor.id}:${String(appState.draw.crdtCounter).padStart(6, '0')}`;
  }

  return payload;
}

async function submitStroke(stroke) {
  if (appState.demo.transport === 'websocket') {
    if (appState.demo.syncStrategy === 'operation') {
      await new Promise((resolve) => {
        socket.emit('board:op:add', { stroke }, (response) => {
          if (!response?.ok) {
            toast(response?.message || '提交失败');
          }
          if (response?.snapshot) {
            applySnapshot(response.snapshot);
          }
          resolve();
        });
      });
      return;
    }

    const nextStrokes = [...appState.board.strokes, stroke];
    await new Promise((resolve) => {
      socket.emit('board:state:set', { strokes: nextStrokes }, (response) => {
        if (!response?.ok) {
          toast(response?.message || '提交失败');
        }
        if (response?.snapshot) {
          applySnapshot(response.snapshot);
        }
        resolve();
      });
    });
    return;
  }

  if (appState.demo.syncStrategy === 'operation') {
    const response = await fetchJson('/api/board/op', {
      method: 'POST',
      body: JSON.stringify({
        user: getUserPayload(),
        stroke,
      }),
    });
    if (response.snapshot) {
      applySnapshot(response.snapshot);
    }
    return;
  }

  const nextStrokes = [...appState.board.strokes, stroke];
  const response = await fetchJson('/api/board/state', {
    method: 'POST',
    body: JSON.stringify({
      user: getUserPayload(),
      strokes: nextStrokes,
    }),
  });

  if (response.snapshot) {
    applySnapshot(response.snapshot);
  }
}

async function pushConfig(partialConfig) {
  if (!isAdmin()) {
    toast('仅管理员可修改');
    return;
  }

  try {
    await fetchJson('/api/demo/config', {
      method: 'POST',
      body: JSON.stringify(partialConfig),
    });
  } catch (error) {
    toast(error.message);
  }
}

async function simulateConflict() {
  if (!isAdmin()) {
    toast('仅管理员可修改');
    return;
  }

  const mode = dom.conflictStrategy.value;
  if (mode !== 'ot' && mode !== 'crdt') {
    toast('请先切换到 OT 或 CRDT');
    return;
  }

  try {
    await fetchJson('/api/demo/config', {
      method: 'POST',
      body: JSON.stringify({
        conflictStrategy: mode,
        syncStrategy: 'operation',
      }),
    });

    appState.demo.conflictStrategy = mode;
    appState.demo.syncStrategy = 'operation';
    renderDemoConfig();

    const baseRevision = appState.board.revision;
    const targetInsert = Math.min(2, appState.board.strokes.length);
    const simId = `sim-${Date.now()}`;
    const shared = {
      mode: 'pen',
      size: 16,
      baseRevision,
      insertIndex: targetInsert,
      points: [
        { x: 120, y: 140, t: Date.now() },
        { x: 420, y: 300, t: Date.now() + 1 },
      ],
    };

    const strokeA = {
      ...shared,
      id: `${simId}-A`,
      color: '#EF4444',
      points: shared.points.map((p) => ({ ...p })),
    };

    const strokeB = {
      ...shared,
      id: `${simId}-B`,
      color: '#2563EB',
      points: shared.points.map((p) => ({ ...p, y: p.y + 10 })),
    };

    if (mode === 'crdt') {
      strokeA.crdtId = 'node-2';
      strokeB.crdtId = 'node-1';
    }

    const sendOne = (stroke, mark, delayMs) => new Promise((resolve) => {
      setTimeout(async () => {
        try {
          const result = await fetchJson('/api/board/op', {
            method: 'POST',
            body: JSON.stringify({
              user: {
                actorId: `sim-${mark}`,
                name: mark,
              },
              stroke,
            }),
          });
          resolve({ ok: true, mark, strokeId: stroke.id, result });
        } catch (error) {
          resolve({ ok: false, mark, strokeId: stroke.id, error: error.message });
        }
      }, delayMs);
    });

    const delayA = 0;
    const delayB = 20;

    const results = await Promise.all([
      sendOne(strokeA, 'A', delayA),
      sendOne(strokeB, 'B', delayB),
    ]);

    await loadBootstrap();

    const lines = [];
    lines.push(`mode: ${mode}`);
    lines.push(`baseRevision: ${baseRevision}`);
    lines.push(`targetInsert: ${targetInsert}`);
    lines.push(`arrival: A(${delayA}ms) -> B(${delayB}ms)`);
    for (const item of results) {
      if (item.ok) {
        lines.push(`${item.mark}: ok, stroke=${item.strokeId}`);
        const conflict = item.result?.conflict;
        if (conflict?.strategy === 'ot') {
          lines.push(
            `${item.mark}: OT transform insert(${conflict.requestedIndex}) => insert(${conflict.transformedIndex}), applied=${conflict.appliedIndex}, shift=${conflict.transformedBy}`,
          );
        }
        if (conflict?.strategy === 'crdt') {
          const order = Array.isArray(conflict.order)
            ? conflict.order.map((entry) => `${entry.id}#${entry.crdtId}`).join(' < ')
            : '-';
          lines.push(`${item.mark}: CRDT orderById ${order}`);
        }
      } else {
        lines.push(`${item.mark}: fail, stroke=${item.strokeId}, msg=${item.error}`);
      }
    }

    const finalPlacement = appState.board.strokes
      .map((stroke, index) => ({ stroke, index }))
      .filter((entry) => entry.stroke.id === strokeA.id || entry.stroke.id === strokeB.id)
      .sort((a, b) => a.index - b.index)
      .map((entry) => {
        const crdt = entry.stroke.crdtId || '-';
        return `final: index=${entry.index}, actor=${entry.stroke.actorId}, stroke=${entry.stroke.id}, crdt=${crdt}`;
      });

    if (finalPlacement.length) {
      lines.push(...finalPlacement);
    }
    lines.push('server console: [recv] [conflict] [resolve]');
    renderConflictProcess(lines);
  } catch (error) {
    toast(error.message);
  }
}

function lockDeniedForCurrentUser() {
  const lock = appState.board.lock;
  if (!lock.enabled) {
    return false;
  }
  if (!lock.holderActorId) {
    return false;
  }
  return lock.holderActorId !== appState.actor.id;
}

function startDraw(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return;
  }

  if (lockDeniedForCurrentUser()) {
    toast(`锁定中：${appState.board.lock.holderName || '他人'}`);
    return;
  }

  event.preventDefault();
  isDrawing = true;

  currentStroke = {
    id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    mode: appState.draw.mode,
    color: appState.draw.color,
    size: appState.draw.size,
    points: [getPoint(event)],
  };

  dom.board.setPointerCapture(event.pointerId);
  redrawBoard();
}

function moveDraw(event) {
  if (!isDrawing || !currentStroke) {
    return;
  }

  event.preventDefault();
  const point = getPoint(event);
  const last = currentStroke.points[currentStroke.points.length - 1];
  const dx = point.x - last.x;
  const dy = point.y - last.y;
  if (dx * dx + dy * dy < 1.6) {
    return;
  }

  currentStroke.points.push(point);
  redrawBoard();
}

async function endDraw() {
  if (!isDrawing || !currentStroke) {
    return;
  }

  isDrawing = false;
  const stroke = buildStrokePayload(currentStroke);
  currentStroke = null;
  redrawBoard();

  try {
    await submitStroke(stroke);
  } catch (error) {
    toast(error.message);
  }
}

async function clearBoard() {
  if (!isAdmin()) {
    toast('仅管理员可清空');
    return;
  }

  try {
    const response = await fetchJson('/api/board/clear', {
      method: 'POST',
    });
    if (response.snapshot) {
      applySnapshot(response.snapshot);
    }
  } catch (error) {
    toast(error.message);
  }
}

function saveBoard() {
  const link = document.createElement('a');
  link.download = `drawboard-${Date.now()}.png`;
  link.href = dom.board.toDataURL('image/png');
  link.click();
}

function setTool(mode) {
  appState.draw.mode = mode;
  updateToolButtons();
}

function setNickname(name) {
  appState.actor.name = name;
  dom.nicknameInput.value = name;
  socket.auth = {
    actorId: appState.actor.id,
    name,
  };
}

async function runRestPollingLoop(loopToken) {
  while (appState.pollLoopToken === loopToken && appState.demo.transport === 'rest') {
    try {
      const response = await fetchJson(`/api/board/poll?since=${appState.board.eventRevision}`);
      if (Array.isArray(response.events)) {
        for (const event of response.events) {
          applyBoardEvent(event);
        }
      }
      if (response.config) {
        appState.demo.transport = response.config.transport || appState.demo.transport;
        appState.demo.pollingInterval = Number(response.config.pollingInterval) || appState.demo.pollingInterval;
        appState.demo.syncStrategy = response.config.syncStrategy || appState.demo.syncStrategy;
        appState.demo.conflictStrategy = response.config.conflictStrategy || appState.demo.conflictStrategy;
      }
      if (response.lock) {
        appState.board.lock = response.lock;
      }

      renderDemoConfig();
      renderLock();
    } catch (error) {
      toast(error.message);
      await sleep(900);
    }

    await sleep(appState.demo.pollingInterval);
  }
}

async function runLongPollLoop(loopToken) {
  while (appState.pollLoopToken === loopToken && appState.demo.transport === 'long-poll') {
    try {
      const response = await fetchJson(`/api/board/long-poll?since=${appState.board.eventRevision}&timeout=25000`);
      if (Array.isArray(response.events)) {
        for (const event of response.events) {
          applyBoardEvent(event);
        }
      }

      if (response.config) {
        appState.demo.transport = response.config.transport || appState.demo.transport;
        appState.demo.pollingInterval = Number(response.config.pollingInterval) || appState.demo.pollingInterval;
        appState.demo.syncStrategy = response.config.syncStrategy || appState.demo.syncStrategy;
        appState.demo.conflictStrategy = response.config.conflictStrategy || appState.demo.conflictStrategy;
      }
      if (response.lock) {
        appState.board.lock = response.lock;
      }

      renderDemoConfig();
      renderLock();
    } catch (error) {
      toast(error.message);
      await sleep(900);
    }
  }
}

function updateTransportLoop() {
  appState.pollLoopToken += 1;
  const token = appState.pollLoopToken;

  if (appState.demo.transport === 'rest') {
    runRestPollingLoop(token);
    return;
  }

  if (appState.demo.transport === 'long-poll') {
    runLongPollLoop(token);
  }
}
async function refreshSession() {
  const payload = await fetchJson('/api/session');
  appState.me.role = payload.role;
  appState.me.username = payload.username;
  appState.me.defaultAdminUsername = payload.defaults?.adminUsername || 'admin';

  if (!dom.nicknameInput.value.trim()) {
    if (payload.username) {
      setNickname(payload.username);
    } else {
      setNickname(appState.actor.name);
    }
  }

  dom.loginUsername.value = appState.me.defaultAdminUsername;
  renderAdmin();
}

async function loadBootstrap() {
  const payload = await fetchJson('/api/bootstrap');
  if (payload.board) {
    applySnapshot(payload.board);
  }
}

function openAdminDialog() {
  dom.loginError.textContent = '';
  dom.loginUsername.value = appState.me.defaultAdminUsername;
  dom.loginPassword.value = '';
  dom.adminDialog.showModal();
}

async function loginAdmin(event) {
  event.preventDefault();
  dom.loginError.textContent = '';

  try {
    await fetchJson('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({
        username: dom.loginUsername.value,
        password: dom.loginPassword.value,
      }),
    });

    dom.adminDialog.close();
    await refreshSession();
    reconnectSocket();
    toast('登录成功');
  } catch (error) {
    dom.loginError.textContent = error.message;
  }
}

async function logoutAdmin() {
  try {
    await fetchJson('/api/admin/logout', {
      method: 'POST',
    });
    await refreshSession();
    reconnectSocket();
    toast('已退出管理员');
  } catch (error) {
    toast(error.message);
  }
}

function reconnectSocket() {
  if (socket.connected) {
    socket.disconnect();
  }
  socket.auth = {
    actorId: appState.actor.id,
    name: appState.actor.name,
  };
  socket.connect();
}

function bindSocketEvents() {
  socket.on('connect', () => {
    appState.socketOnline = true;
    renderConnection();

    socket.emit('presence:set-name', appState.actor.name, () => {});
  });

  socket.on('disconnect', () => {
    appState.socketOnline = false;
    renderConnection();
  });

  socket.on('board:snapshot', (snapshot) => {
    applySnapshot(snapshot);
    updateTransportLoop();
  });

  socket.on('board:event', (event) => {
    if (appState.demo.transport !== 'websocket') {
      return;
    }
    applyBoardEvent(event);
  });

  socket.on('demo:config', (payload) => {
    if (payload?.config) {
      appState.demo.transport = payload.config.transport || appState.demo.transport;
      appState.demo.pollingInterval = Number(payload.config.pollingInterval) || appState.demo.pollingInterval;
      appState.demo.syncStrategy = payload.config.syncStrategy || appState.demo.syncStrategy;
      appState.demo.conflictStrategy = payload.config.conflictStrategy || appState.demo.conflictStrategy;
    }
    if (payload?.lock) {
      appState.board.lock = payload.lock;
    }

    renderDemoConfig();
    renderLock();
    updateTransportLoop();
  });

  socket.on('lock:update', (lock) => {
    if (!lock) {
      return;
    }
    appState.board.lock = lock;
    renderLock();
  });
}

function bindEvents() {
  window.addEventListener('resize', resizeCanvas);

  dom.penBtn.addEventListener('click', () => setTool('pen'));
  dom.eraserBtn.addEventListener('click', () => setTool('eraser'));

  dom.colorInput.addEventListener('input', () => {
    appState.draw.color = dom.colorInput.value.toUpperCase();
    if (appState.draw.mode === 'eraser') {
      setTool('pen');
    }
  });

  dom.sizeRange.addEventListener('input', () => {
    appState.draw.size = Number(dom.sizeRange.value) || 4;
    updateToolbarMeta();
  });

  dom.board.addEventListener('pointerdown', startDraw);
  dom.board.addEventListener('pointermove', moveDraw);
  dom.board.addEventListener('pointerup', endDraw);
  dom.board.addEventListener('pointercancel', endDraw);

  dom.clearBoardBtn.addEventListener('click', clearBoard);
  dom.saveBoardBtn.addEventListener('click', saveBoard);

  dom.saveNicknameBtn.addEventListener('click', () => {
    const next = dom.nicknameInput.value.trim();
    if (!next) {
      toast('昵称不能为空');
      return;
    }

    setNickname(next);
    socket.emit('presence:set-name', next, (response) => {
      if (response?.ok) {
        return;
      }
      toast('昵称更新失败');
    });
  });

  dom.transportMode.addEventListener('change', () => {
    pushConfig({ transport: dom.transportMode.value });
  });

  dom.pollingIntervalRange.addEventListener('input', () => {
    dom.pollingIntervalValue.textContent = dom.pollingIntervalRange.value;
  });

  dom.pollingIntervalRange.addEventListener('change', () => {
    pushConfig({ pollingInterval: Number(dom.pollingIntervalRange.value) || 1200 });
  });

  dom.syncStrategy.addEventListener('change', () => {
    pushConfig({ syncStrategy: dom.syncStrategy.value });
  });

  dom.conflictStrategy.addEventListener('change', () => {
    pushConfig({ conflictStrategy: dom.conflictStrategy.value });
    renderConflictProcess([]);
  });

  dom.conflictSimulateBtn.addEventListener('click', simulateConflict);

  dom.lockAcquireBtn.addEventListener('click', () => {
    socket.emit('lock:acquire', (response) => {
      if (!response?.ok) {
        toast(response?.message || '申请失败');
      }
      if (response?.lock) {
        appState.board.lock = response.lock;
        renderLock();
      }
    });
  });

  dom.lockReleaseBtn.addEventListener('click', () => {
    socket.emit('lock:release', (response) => {
      if (!response?.ok) {
        toast(response?.message || '释放失败');
      }
      if (response?.lock) {
        appState.board.lock = response.lock;
        renderLock();
      }
    });
  });

  dom.adminActionBtn.addEventListener('click', async () => {
    if (isAdmin()) {
      await logoutAdmin();
      return;
    }
    openAdminDialog();
  });

  dom.adminLoginForm.addEventListener('submit', loginAdmin);
  dom.cancelLoginBtn.addEventListener('click', () => {
    dom.adminDialog.close();
  });
}

async function init() {
  bindEvents();
  bindSocketEvents();

  updateToolButtons();
  updateToolbarMeta();
  renderConnection();
  renderConflictProcess([]);

  await refreshSession();
  await loadBootstrap();

  resizeCanvas();
  reconnectSocket();
}

init().catch((error) => {
  toast(error.message);
});
