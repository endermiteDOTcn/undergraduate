/**
 * 游戏核心模块
 * 包含游戏规则和逻辑
 */

class GameCore {
  /**
   * 创建游戏核心实例
   * @param {Object} options - 配置选项
   */
  constructor(options = {}) {
    // 默认配置
    this.config = {
      boardSize: 15,
      empty: 0,
      black: 1,
      white: 2,
      ...options
    };

    // 游戏状态
    this.board = [];
    this.currentPlayer = this.config.black;
    this.gameOver = false;
    this.winner = null;

    // 初始化棋盘
    this.initBoard();
  }

  /**
   * 初始化棋盘
   */
  initBoard() {
    this.board = [];
    for (let i = 0; i < this.config.boardSize; i++) {
      this.board[i] = [];
      for (let j = 0; j < this.config.boardSize; j++) {
        this.board[i][j] = this.config.empty;
      }
    }
    this.currentPlayer = this.config.black;
    this.gameOver = false;
    this.winner = null;
  }

  /**
   * 获取棋盘状态（深拷贝）
   * @returns {Array} 棋盘数组
   */
  getBoard() {
    return this.board.map(row => [...row]);
  }

  /**
   * 设置棋盘状态
   * @param {Array} newBoard - 新棋盘数组
   */
  setBoard(newBoard) {
    if (!Array.isArray(newBoard) || newBoard.length !== this.config.boardSize) {
      throw new Error('无效的棋盘数据');
    }

    // 验证每行
    for (let i = 0; i < this.config.boardSize; i++) {
      if (!Array.isArray(newBoard[i]) || newBoard[i].length !== this.config.boardSize) {
        throw new Error(`第 ${i} 行数据无效`);
      }

      // 验证每个单元格
      for (let j = 0; j < this.config.boardSize; j++) {
        const cell = newBoard[i][j];
        if (cell !== this.config.empty && cell !== this.config.black && cell !== this.config.white) {
          throw new Error(`无效的棋子值: ${cell} 在位置 (${i}, ${j})`);
        }
      }
    }

    this.board = newBoard.map(row => [...row]);
  }

  /**
   * 落子
   * @param {number} row - 行 (0-14)
   * @param {number} col - 列 (0-14)
   * @param {number} player - 玩家 (可选，默认当前玩家)
   * @returns {Object} 结果对象
   */
  makeMove(row, col, player = null) {
    // 验证游戏状态
    if (this.gameOver) {
      return { success: false, error: '游戏已结束' };
    }

    // 验证坐标
    if (row < 0 || row >= this.config.boardSize || col < 0 || col >= this.config.boardSize) {
      return { success: false, error: '落子位置超出棋盘范围' };
    }

    // 验证位置是否为空
    if (this.board[row][col] !== this.config.empty) {
      return { success: false, error: '该位置已有棋子' };
    }

    // 确定玩家
    const movePlayer = player || this.currentPlayer;
    if (movePlayer !== this.config.black && movePlayer !== this.config.white) {
      return { success: false, error: '无效的玩家' };
    }

    // 执行落子
    this.board[row][col] = movePlayer;

    // 检查胜负
    const winResult = this.checkWin(row, col, movePlayer);
    if (winResult.win) {
      this.gameOver = true;
      this.winner = movePlayer;
      return {
        success: true,
        win: true,
        winner: movePlayer,
        winLine: winResult.line,
        isDraw: false
      };
    }

    // 检查平局
    if (this.checkDraw()) {
      this.gameOver = true;
      this.winner = this.config.empty; // 平局
      return {
        success: true,
        win: false,
        winner: this.config.empty,
        isDraw: true
      };
    }

    // 切换玩家
    this.currentPlayer = this.currentPlayer === this.config.black ? this.config.white : this.config.black;

    return {
      success: true,
      win: false,
      isDraw: false,
      nextPlayer: this.currentPlayer
    };
  }

  /**
   * 检查是否获胜
   * @param {number} row - 行
   * @param {number} col - 列
   * @param {number} player - 玩家
   * @returns {Object} 结果对象
   */
  checkWin(row, col, player) {
    const directions = [
      { dx: 1, dy: 0 },   // 水平
      { dx: 0, dy: 1 },   // 垂直
      { dx: 1, dy: 1 },   // 主对角线
      { dx: 1, dy: -1 }   // 副对角线
    ];

    for (const dir of directions) {
      const line = this.checkDirection(row, col, player, dir.dx, dir.dy);
      if (line.length >= 5) {
        return { win: true, line };
      }
    }

    return { win: false, line: [] };
  }

  /**
   * 检查特定方向
   * @param {number} row - 起始行
   * @param {number} col - 起始列
   * @param {number} player - 玩家
   * @param {number} dx - X方向
   * @param {number} dy - Y方向
   * @returns {Array} 连续棋子位置数组
   */
  checkDirection(row, col, player, dx, dy) {
    const line = [{ row, col }];

    // 正向检查
    for (let i = 1; i <= 4; i++) {
      const r = row + dx * i;
      const c = col + dy * i;

      if (r < 0 || r >= this.config.boardSize || c < 0 || c >= this.config.boardSize) {
        break;
      }

      if (this.board[r][c] === player) {
        line.push({ row: r, col: c });
      } else {
        break;
      }
    }

    // 反向检查
    for (let i = 1; i <= 4; i++) {
      const r = row - dx * i;
      const c = col - dy * i;

      if (r < 0 || r >= this.config.boardSize || c < 0 || c >= this.config.boardSize) {
        break;
      }

      if (this.board[r][c] === player) {
        line.unshift({ row: r, col: c });
      } else {
        break;
      }
    }

    return line;
  }

  /**
   * 检查是否平局
   * @returns {boolean} 是否平局
   */
  checkDraw() {
    for (let i = 0; i < this.config.boardSize; i++) {
      for (let j = 0; j < this.config.boardSize; j++) {
        if (this.board[i][j] === this.config.empty) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * 获取当前玩家
   * @returns {number} 当前玩家 (1=黑方, 2=白方)
   */
  getCurrentPlayer() {
    return this.currentPlayer;
  }

  /**
   * 设置当前玩家
   * @param {number} player - 玩家 (1=黑方, 2=白方)
   */
  setCurrentPlayer(player) {
    if (player !== this.config.black && player !== this.config.white) {
      throw new Error('无效的玩家值');
    }
    this.currentPlayer = player;
  }

  /**
   * 获取游戏状态
   * @returns {Object} 游戏状态对象
   */
  getGameState() {
    return {
      board: this.getBoard(),
      currentPlayer: this.currentPlayer,
      gameOver: this.gameOver,
      winner: this.winner,
      isDraw: this.winner === this.config.empty && this.gameOver
    };
  }

  /**
   * 重置游戏
   */
  reset() {
    this.initBoard();
  }

  /**
   * 验证落子有效性（不实际落子）
   * @param {number} row - 行
   * @param {number} col - 列
   * @param {number} player - 玩家
   * @returns {Object} 验证结果
   */
  validateMove(row, col, player = null) {
    // 验证坐标
    if (row < 0 || row >= this.config.boardSize || col < 0 || col >= this.config.boardSize) {
      return { valid: false, error: '落子位置超出棋盘范围' };
    }

    // 验证位置是否为空
    if (this.board[row][col] !== this.config.empty) {
      return { valid: false, error: '该位置已有棋子' };
    }

    // 验证玩家
    const movePlayer = player || this.currentPlayer;
    if (movePlayer !== this.config.black && movePlayer !== this.config.white) {
      return { valid: false, error: '无效的玩家' };
    }

    return { valid: true, player: movePlayer };
  }

  /**
   * 检查游戏是否结束
   * @returns {boolean} 是否结束
   */
  isGameOver() {
    return this.gameOver;
  }

  /**
   * 获取获胜者
   * @returns {number|null} 获胜者 (1=黑方, 2=白方, 0=平局, null=未结束)
   */
  getWinner() {
    if (!this.gameOver) return null;
    return this.winner;
  }

  /**
   * 生成棋盘字符串（用于调试）
   * @returns {string} 棋盘字符串表示
   */
  boardToString() {
    let str = '';
    for (let i = 0; i < this.config.boardSize; i++) {
      for (let j = 0; j < this.config.boardSize; j++) {
        const cell = this.board[i][j];
        if (cell === this.config.empty) {
          str += '.';
        } else if (cell === this.config.black) {
          str += 'B';
        } else {
          str += 'W';
        }
        str += ' ';
      }
      str += '\n';
    }
    return str;
  }
}

// 全局导出
window.GameCore = GameCore;