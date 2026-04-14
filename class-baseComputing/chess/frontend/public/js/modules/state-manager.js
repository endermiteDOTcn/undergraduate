/**
 * 状态管理模块
 * 负责全局游戏状态管理，实现观察者模式
 */

// 初始状态
const initialState = {
  // 游戏常量
  BOARD_SIZE: 15,
  CELL_SIZE: 40,
  EMPTY: 0,
  BLACK: 1,
  WHITE: 2,

  // 游戏状态
  gameMode: 'local',      // 'local' | 'ai' | 'online'
  aiDifficulty: 1,        // 1 | 2 | 3
  currentPlayer: 1,       // 1=黑方, 2=白方
  board: [],              // 15x15二维数组
  gameOver: false,

  // 联机模式状态
  myColor: null,          // 'black' | 'white'
  roomId: null,
  socket: null,           // Socket.IO实例

  // UI状态
  canvas: null,
  ctx: null,
  infoBar: null,
  restartBtn: null,
  difficultySelector: null,
  roomSection: null,
  roomInput: null,
  createRoomBtn: null,
  joinRoomBtn: null
};

// 当前状态（私有）
let _state = { ...initialState };

// 观察者列表
const _observers = new Map();

/**
 * 初始化状态管理器
 * @param {Object} config - 配置对象
 */
function initStateManager(config = {}) {
  // 合并初始状态和配置
  _state = { ...initialState, ...config };

  // 初始化棋盘
  initBoard();

  console.log('状态管理器初始化完成');
}

/**
 * 获取状态值
 * @param {string} key - 状态键名
 * @returns {*} 状态值
 */
function getState(key) {
  if (key === undefined) {
    return { ..._state }; // 返回浅拷贝
  }
  return _state[key];
}

/**
 * 设置状态值
 * @param {string} key - 状态键名
 * @param {*} value - 新值
 * @param {boolean} silent - 是否静默更新（不通知观察者）
 */
function setState(key, value, silent = false) {
  const oldValue = _state[key];

  // 如果值未改变，直接返回
  if (oldValue === value) return;

  // 更新状态
  _state[key] = value;

  // 通知观察者
  if (!silent) {
    notifyObservers(key, value, oldValue);
  }
}

/**
 * 批量更新状态
 * @param {Object} updates - 状态更新对象
 * @param {boolean} silent - 是否静默更新
 */
function batchUpdate(updates, silent = false) {
  Object.keys(updates).forEach(key => {
    setState(key, updates[key], silent);
  });

  // 批量更新后一次性通知所有观察者
  if (!silent) {
    notifyObservers('batch', updates);
  }
}

/**
 * 重置游戏状态
 */
function resetGameState() {
  // 重置游戏相关状态
  _state.currentPlayer = _state.BLACK;
  _state.board = [];
  _state.gameOver = false;

  // 初始化棋盘
  initBoard();

  // 保留联机模式相关状态
  // 注意：不清除 myColor, roomId, socket

  // 通知观察者
  notifyObservers('reset', _state);
}

/**
 * 初始化棋盘
 */
function initBoard() {
  const board = [];
  for (let i = 0; i < _state.BOARD_SIZE; i++) {
    board[i] = [];
    for (let j = 0; j < _state.BOARD_SIZE; j++) {
      board[i][j] = _state.EMPTY;
    }
  }
  _state.board = board;
}

/**
 * 落子
 * @param {number} row - 行 (0-14)
 * @param {number} col - 列 (0-14)
 * @param {number} player - 玩家 (1=黑方, 2=白方)
 * @returns {boolean} 是否落子成功
 */
function makeMove(row, col, player = null) {
  if (_state.gameOver) return false;

  // 验证位置
  if (row < 0 || row >= _state.BOARD_SIZE || col < 0 || col >= _state.BOARD_SIZE) {
    return false;
  }

  // 检查是否为空位
  if (_state.board[row][col] !== _state.EMPTY) {
    return false;
  }

  // 使用指定玩家或当前玩家
  const movePlayer = player || _state.currentPlayer;

  // 更新棋盘
  const newBoard = [..._state.board];
  newBoard[row] = [...newBoard[row]]; // 复制行
  newBoard[row][col] = movePlayer;

  // 更新状态
  _state.board = newBoard;

  // 检查胜负
  const win = checkWin(row, col, movePlayer);
  if (win) {
    _state.gameOver = true;
    notifyObservers('move', { row, col, player: movePlayer, win: true, winner: movePlayer });
    notifyObservers('gameOver', { winner: movePlayer });
    return true;
  }

  // 检查平局
  const draw = checkDraw();
  if (draw) {
    _state.gameOver = true;
    notifyObservers('move', { row, col, player: movePlayer, win: false, draw: true });
    notifyObservers('gameOver', { winner: _state.EMPTY }); // 平局
    return true;
  }

  // 切换玩家
  _state.currentPlayer = _state.currentPlayer === _state.BLACK ? _state.WHITE : _state.BLACK;

  // 通知观察者
  notifyObservers('move', { row, col, player: movePlayer, win: false, draw: false });
  return true;
}

/**
 * 检查是否获胜
 * @param {number} row - 行
 * @param {number} col - 列
 * @param {number} player - 玩家
 * @returns {boolean} 是否获胜
 */
function checkWin(row, col, player) {
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];

  for (let [dx, dy] of dirs) {
    let count = 1;

    // 正向检查
    for (let i = 1; i <= 4; i++) {
      const r = row + dx * i;
      const c = col + dy * i;
      if (r < 0 || r >= _state.BOARD_SIZE || c < 0 || c >= _state.BOARD_SIZE) break;
      if (_state.board[r][c] === player) count++;
      else break;
    }

    // 反向检查
    for (let i = 1; i <= 4; i++) {
      const r = row - dx * i;
      const c = col - dy * i;
      if (r < 0 || r >= _state.BOARD_SIZE || c < 0 || c >= _state.BOARD_SIZE) break;
      if (_state.board[r][c] === player) count++;
      else break;
    }

    if (count >= 5) return true;
  }

  return false;
}

/**
 * 检查是否平局
 * @returns {boolean} 是否平局
 */
function checkDraw() {
  for (let i = 0; i < _state.BOARD_SIZE; i++) {
    for (let j = 0; j < _state.BOARD_SIZE; j++) {
      if (_state.board[i][j] === _state.EMPTY) {
        return false;
      }
    }
  }
  return true;
}

/**
 * 注册观察者
 * @param {string} event - 事件名称
 * @param {Function} callback - 回调函数
 * @returns {Function} 取消注册函数
 */
function subscribe(event, callback) {
  if (!_observers.has(event)) {
    _observers.set(event, []);
  }

  const observers = _observers.get(event);
  observers.push(callback);

  // 返回取消注册函数
  return () => {
    const index = observers.indexOf(callback);
    if (index > -1) {
      observers.splice(index, 1);
    }
  };
}

/**
 * 通知观察者
 * @param {string} event - 事件名称
 * @param {*} data - 事件数据
 * @param {*} oldData - 旧数据
 */
function notifyObservers(event, data, oldData) {
  if (!_observers.has(event)) return;

  const observers = _observers.get(event);
  observers.forEach(callback => {
    try {
      callback(data, oldData);
    } catch (err) {
      console.error(`观察者回调错误 (${event}):`, err);
    }
  });
}

/**
 * 获取棋盘快照（深拷贝）
 * @returns {Array} 棋盘副本
 */
function getBoardSnapshot() {
  return _state.board.map(row => [...row]);
}

/**
 * 导出公共API
 */
const StateManager = {
  init: initStateManager,
  get: getState,
  set: setState,
  batchUpdate,
  resetGameState,
  makeMove,
  checkWin,
  checkDraw,
  subscribe,
  getBoardSnapshot
};

// 全局导出（兼容旧代码）
window.StateManager = StateManager;