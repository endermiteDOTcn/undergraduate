/**
 * Canvas渲染器模块
 * 负责棋盘和棋子的绘制，支持响应式设计
 */

class Renderer {
  /**
   * 创建渲染器实例
   * @param {HTMLCanvasElement} canvasElement - Canvas元素
   * @param {Object} options - 配置选项
   */
  constructor(canvasElement, options = {}) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');

    // 默认配置
    this.config = {
      boardSize: 15,
      cellSize: 40,
      boardColor: '#dcb35c',
      lineColor: '#000000',
      pieceColors: {
        black: '#000000',
        white: '#ffffff'
      },
      pieceBorderColor: '#333333',
      pieceShadowColor: 'rgba(0, 0, 0, 0.2)',
      responsive: true,
      minCellSize: 20,
      maxCellSize: 50,
      ...options
    };

    // 当前棋盘大小
    this.currentCellSize = this.config.cellSize;
    this.boardOffset = this.currentCellSize; // 棋盘边距

    // 绑定事件处理器
    this.handleResize = this.handleResize.bind(this);

    // 初始化
    this.init();
  }

  /**
   * 初始化渲染器
   */
  init() {
    if (this.config.responsive) {
      this.setupResponsive();
    } else {
      this.updateCanvasSize();
    }

    // 绘制初始棋盘
    this.drawEmptyBoard();
  }

  /**
   * 设置响应式支持
   */
  setupResponsive() {
    // 初始更新
    this.updateCanvasSize();

    // 监听窗口大小变化
    window.addEventListener('resize', this.handleResize);

    // 监听主题变化
    document.addEventListener('themechange', this.handleResize);
  }

  /**
   * 处理窗口大小变化
   */
  handleResize() {
    this.updateCanvasSize();
  }

  /**
   * 更新Canvas尺寸
   */
  updateCanvasSize() {
    if (!this.config.responsive) {
      return;
    }

    const container = this.canvas.parentElement;
    if (!container) return;

    // 计算可用空间
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const maxSize = Math.min(containerWidth, containerHeight) - 40; // 减去边距

    // 计算单元格大小
    let cellSize = Math.floor(maxSize / this.config.boardSize);
    cellSize = Math.max(this.config.minCellSize, Math.min(cellSize, this.config.maxCellSize));

    // 更新尺寸
    this.currentCellSize = cellSize;
    this.boardOffset = cellSize;

    // 设置Canvas尺寸
    const canvasSize = cellSize * this.config.boardSize + this.boardOffset * 2;
    this.canvas.width = canvasSize;
    this.canvas.height = canvasSize;

    // 设置CSS尺寸（保持高宽比）
    this.canvas.style.width = `${canvasSize}px`;
    this.canvas.style.height = `${canvasSize}px`;

    console.log(`Canvas尺寸更新: ${canvasSize}×${canvasSize}, 单元格: ${cellSize}px`);
  }

  /**
   * 绘制空棋盘
   */
  drawEmptyBoard() {
    // 清除Canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 绘制棋盘背景
    this.ctx.fillStyle = this.getBoardColor();
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 绘制网格线
    this.drawGrid();
  }

  /**
   * 绘制网格线
   */
  drawGrid() {
    const { boardSize } = this.config;
    const cellSize = this.currentCellSize;
    const offset = this.boardOffset;

    this.ctx.strokeStyle = this.config.lineColor;
    this.ctx.lineWidth = 1;

    // 绘制水平线
    for (let i = 0; i < boardSize; i++) {
      const y = offset + i * cellSize;

      this.ctx.beginPath();
      this.ctx.moveTo(offset, y);
      this.ctx.lineTo(offset + (boardSize - 1) * cellSize, y);
      this.ctx.stroke();
    }

    // 绘制垂直线
    for (let i = 0; i < boardSize; i++) {
      const x = offset + i * cellSize;

      this.ctx.beginPath();
      this.ctx.moveTo(x, offset);
      this.ctx.lineTo(x, offset + (boardSize - 1) * cellSize);
      this.ctx.stroke();
    }
  }

  /**
   * 绘制棋子
   * @param {number} row - 行 (0-14)
   * @param {number} col - 列 (0-14)
   * @param {number} player - 玩家 (1=黑方, 2=白方)
   * @param {Object} options - 绘制选项
   */
  drawPiece(row, col, player, options = {}) {
    const { animate = false, scale = 1 } = options;
    const cellSize = this.currentCellSize;
    const offset = this.boardOffset;

    const x = offset + col * cellSize;
    const y = offset + row * cellSize;
    const radius = cellSize * 0.4 * scale;

    // 棋子颜色
    const pieceColor = player === 1 ? this.config.pieceColors.black : this.config.pieceColors.white;

    // 保存当前上下文
    this.ctx.save();

    if (animate) {
      // 动画效果：缩放
      this.ctx.globalAlpha = 0.8;
    }

    // 绘制棋子
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);

    // 填充颜色
    this.ctx.fillStyle = pieceColor;
    this.ctx.fill();

    // 边框
    this.ctx.strokeStyle = this.config.pieceBorderColor;
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    // 阴影效果
    if (this.config.pieceShadowColor) {
      this.ctx.shadowColor = this.config.pieceShadowColor;
      this.ctx.shadowBlur = 4;
      this.ctx.shadowOffsetY = 2;
      this.ctx.stroke();
    }

    this.ctx.restore();
  }

  /**
   * 绘制整个棋盘
   * @param {Array} board - 棋盘数组 (15x15)
   */
  drawBoard(board) {
    // 绘制空棋盘
    this.drawEmptyBoard();

    // 绘制所有棋子
    if (!board || !Array.isArray(board)) {
      console.warn('无效的棋盘数据');
      return;
    }

    const { boardSize } = this.config;

    for (let row = 0; row < boardSize; row++) {
      for (let col = 0; col < boardSize; col++) {
        const cell = board[row][col];
        if (cell !== 0) { // 0表示空位
          this.drawPiece(row, col, cell);
        }
      }
    }
  }

  /**
   * 高亮获胜连线
   * @param {Array} winLine - 获胜棋子位置数组 [{row, col}, ...]
   */
  highlightWinLine(winLine) {
    if (!winLine || !Array.isArray(winLine) || winLine.length === 0) {
      return;
    }

    const cellSize = this.currentCellSize;
    const offset = this.boardOffset;
    const radius = cellSize * 0.15;

    this.ctx.save();

    // 设置高亮样式
    this.ctx.strokeStyle = '#ff0000';
    this.ctx.lineWidth = 3;
    this.ctx.lineCap = 'round';

    // 绘制连线
    this.ctx.beginPath();

    winLine.forEach((pos, index) => {
      const x = offset + pos.col * cellSize;
      const y = offset + pos.row * cellSize;

      if (index === 0) {
        this.ctx.moveTo(x, y);
      } else {
        this.ctx.lineTo(x, y);
      }
    });

    this.ctx.stroke();

    // 绘制高亮点
    winLine.forEach(pos => {
      const x = offset + pos.col * cellSize;
      const y = offset + pos.row * cellSize;

      this.ctx.beginPath();
      this.ctx.arc(x, y, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
      this.ctx.fill();
    });

    this.ctx.restore();
  }

  /**
   * 获取棋盘颜色（从CSS变量或默认值）
   * @returns {string} 棋盘颜色
   */
  getBoardColor() {
    // 尝试从CSS变量获取
    if (typeof window !== 'undefined' && window.getComputedStyle) {
      try {
        const root = document.documentElement;
        const boardColor = getComputedStyle(root).getPropertyValue('--board-color').trim();
        if (boardColor) {
          return boardColor;
        }
      } catch (err) {
        console.warn('无法获取CSS变量 --board-color:', err);
      }
    }

    // 返回默认颜色
    return this.config.boardColor;
  }

  /**
   * 屏幕坐标转换为棋盘坐标
   * @param {number} screenX - 屏幕X坐标
   * @param {number} screenY - 屏幕Y坐标
   * @returns {Object|null} 棋盘坐标 {row, col} 或 null
   */
  screenToBoard(screenX, screenY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = screenX - rect.left;
    const y = screenY - rect.top;

    const cellSize = this.currentCellSize;
    const offset = this.boardOffset;

    // 计算棋盘坐标
    const col = Math.round((x - offset) / cellSize);
    const row = Math.round((y - offset) / cellSize);

    // 验证坐标
    if (row >= 0 && row < this.config.boardSize && col >= 0 && col < this.config.boardSize) {
      return { row, col };
    }

    return null;
  }

  /**
   * 棋盘坐标转换为屏幕坐标
   * @param {number} row - 行
   * @param {number} col - 列
   * @returns {Object} 屏幕坐标 {x, y}
   */
  boardToScreen(row, col) {
    const cellSize = this.currentCellSize;
    const offset = this.boardOffset;

    const x = offset + col * cellSize;
    const y = offset + row * cellSize;

    return { x, y };
  }

  /**
   * 显示落子动画
   * @param {number} row - 行
   * @param {number} col - 列
   * @param {number} player - 玩家
   * @param {number} duration - 动画持续时间 (毫秒)
   * @returns {Promise} 动画完成Promise
   */
  animateMove(row, col, player, duration = 300) {
    return new Promise(resolve => {
      const startTime = Date.now();
      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // 计算缩放比例（从0到1）
        const scale = progress;

        // 重绘棋盘（保留已有棋子）
        const currentBoard = this.getCurrentBoard();
        this.drawBoard(currentBoard);

        // 绘制动画棋子
        this.drawPiece(row, col, player, { animate: true, scale });

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          // 动画完成，绘制最终棋子
          this.drawPiece(row, col, player);
          resolve();
        }
      };

      animate();
    });
  }

  /**
   * 获取当前棋盘状态（需要外部提供）
   * @returns {Array} 棋盘数组
   */
  getCurrentBoard() {
    // 这个方法需要由外部状态管理器提供
    // 这里返回空数组，实际使用时应由外部设置
    return [];
  }

  /**
   * 设置当前棋盘获取器
   * @param {Function} boardGetter - 棋盘获取函数
   */
  setBoardGetter(boardGetter) {
    if (typeof boardGetter === 'function') {
      this.getCurrentBoard = boardGetter;
    }
  }

  /**
   * 销毁渲染器
   */
  destroy() {
    // 移除事件监听
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('themechange', this.handleResize);

    // 清除Canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

// 全局导出
window.Renderer = Renderer;