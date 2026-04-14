/**
 * 五子棋主应用入口
 * 协调所有模块，管理游戏流程
 */

// 应用状态
const App = {
  // 模块实例
  modules: {
    state: null,
    renderer: null,
    socket: null,
    ui: null,
    game: null
  },

  // 初始化状态
  initialized: false,

  /**
   * 初始化应用
   */
  init() {
    if (this.initialized) {
      console.warn('应用已经初始化');
      return;
    }

    console.log('正在初始化五子棋应用...');

    try {
      // 1. 初始化状态管理器
      this.initStateManager();

      // 2. 初始化UI控制器
      this.initUIController();

      // 3. 初始化渲染器
      this.initRenderer();

      // 4. 初始化游戏核心
      this.initGameCore();

      // 5. 设置模块间通信
      this.setupModuleCommunication();

      // 6. 启动应用
      this.start();

      this.initialized = true;
      console.log('应用初始化完成');

    } catch (error) {
      console.error('应用初始化失败:', error);
      this.showError('应用初始化失败，请刷新页面重试');
    }
  },

  /**
   * 初始化状态管理器
   */
  initStateManager() {
    console.log('初始化状态管理器...');

    // 获取DOM元素引用
    const canvas = document.getElementById('canvas');
    const infoBar = document.getElementById('infoBar');
    const restartBtn = document.getElementById('restartBtn');
    const difficultySelector = document.getElementById('difficultySelector');
    const roomSection = document.getElementById('roomSection');
    const roomInput = document.getElementById('roomInput');
    const createRoomBtn = document.getElementById('createRoomBtn');
    const joinRoomBtn = document.getElementById('joinRoomBtn');

    // 初始化状态管理器
    window.StateManager.init({
      canvas,
      ctx: canvas ? canvas.getContext('2d') : null,
      infoBar,
      restartBtn,
      difficultySelector,
      roomSection,
      roomInput,
      createRoomBtn,
      joinRoomBtn
    });

    this.modules.state = window.StateManager;
  },

  /**
   * 初始化UI控制器
   */
  initUIController() {
    console.log('初始化UI控制器...');

    if (!window.UIController) {
      throw new Error('UIController模块未加载');
    }

    this.modules.ui = new window.UIController();
    const uiInitSuccess = this.modules.ui.init();

    if (!uiInitSuccess) {
      throw new Error('UI控制器初始化失败');
    }
  },

  /**
   * 初始化渲染器
   */
  initRenderer() {
    console.log('初始化渲染器...');

    const canvas = document.getElementById('canvas');
    if (!canvas) {
      throw new Error('Canvas元素未找到');
    }

    if (!window.Renderer) {
      throw new Error('Renderer模块未加载');
    }

    // 创建渲染器实例
    this.modules.renderer = new window.Renderer(canvas, {
      responsive: true,
      minCellSize: 20,
      maxCellSize: 50
    });

    // 设置棋盘获取器
    this.modules.renderer.setBoardGetter(() => {
      return this.modules.state.get('board') || [];
    });
  },

  /**
   * 初始化游戏核心
   */
  initGameCore() {
    console.log('初始化游戏核心...');

    if (!window.GameCore) {
      throw new Error('GameCore模块未加载');
    }

    this.modules.game = new window.GameCore();
  },

  /**
   * 设置模块间通信
   */
  setupModuleCommunication() {
    console.log('设置模块间通信...');

    // UI事件处理
    this.setupUIEvents();

    // 状态变化监听
    this.setupStateListeners();

    // 游戏事件处理
    this.setupGameEvents();
  },

  /**
   * 设置UI事件处理
   */
  setupUIEvents() {
    const ui = this.modules.ui;

    // 模式切换
    ui.on('modechange', (data) => {
      console.log('模式切换:', data.mode);
      this.modules.state.set('gameMode', data.mode);
      this.handleModeChange(data.mode);
    });

    // 难度切换
    ui.on('difficultychange', (data) => {
      console.log('难度切换:', data.difficulty);
      this.modules.state.set('aiDifficulty', data.difficulty);
    });

    // 画布点击
    ui.on('canvasclick', (data) => {
      this.handleCanvasClick(data);
    });

    // 重新开始
    ui.on('restartclick', () => {
      this.handleRestart();
    });

    // 创建房间
    ui.on('createroomclick', () => {
      this.handleCreateRoom();
    });

    // 加入房间
    ui.on('joinroomclick', (data) => {
      this.handleJoinRoom(data.roomId);
    });
  },

  /**
   * 设置状态监听器
   */
  setupStateListeners() {
    const state = this.modules.state;

    // 棋盘变化
    state.subscribe('move', (data) => {
      this.handleMove(data);
    });

    // 游戏结束
    state.subscribe('gameOver', (data) => {
      this.handleGameOver(data);
    });

    // 状态重置
    state.subscribe('reset', (data) => {
      this.handleReset(data);
    });
  },

  /**
   * 设置游戏事件
   */
  setupGameEvents() {
    // 主题变化
    document.addEventListener('themechange', (event) => {
      console.log('主题变化:', event.detail.theme);
      // 重新绘制棋盘以适应主题颜色
      if (this.modules.renderer) {
        this.modules.renderer.drawEmptyBoard();
        const board = this.modules.state.get('board');
        if (board && board.length > 0) {
          this.modules.renderer.drawBoard(board);
        }
      }
    });
  },

  /**
   * 处理模式切换
   * @param {string} mode - 游戏模式
   */
  handleModeChange(mode) {
    // 重置游戏状态
    this.modules.state.resetGameState();

    // 更新UI信息
    this.updateGameInfo();

    // 根据模式执行不同操作
    switch (mode) {
      case 'local':
        this.modules.ui.showMessage('本地双人模式已启动', 'success', 2000);
        break;

      case 'ai':
        this.modules.ui.showMessage('人机对战模式已启动', 'success', 2000);
        // 这里可以初始化AI连接
        break;

      case 'online':
        this.modules.ui.showMessage('联机对战模式已启动', 'success', 2000);
        // 这里可以显示房间操作界面
        break;
    }
  },

  /**
   * 处理画布点击
   * @param {Object} data - 点击数据
   */
  handleCanvasClick(data) {
    // 转换屏幕坐标为棋盘坐标
    const boardPos = this.modules.renderer.screenToBoard(data.x, data.y);
    if (!boardPos) {
      console.log('点击位置不在棋盘内');
      return;
    }

    const { row, col } = boardPos;
    const gameMode = this.modules.state.get('gameMode');

    console.log(`画布点击: (${row}, ${col}), 模式: ${gameMode}`);

    // 根据游戏模式处理落子
    switch (gameMode) {
      case 'local':
        this.handleLocalMove(row, col);
        break;

      case 'ai':
        this.handleAIMove(row, col);
        break;

      case 'online':
        this.handleOnlineMove(row, col);
        break;
    }
  },

  /**
   * 处理本地模式落子
   * @param {number} row - 行
   * @param {number} col - 列
   */
  handleLocalMove(row, col) {
    const moveResult = this.modules.state.makeMove(row, col);
    if (moveResult) {
      // 更新渲染
      const board = this.modules.state.get('board');
      this.modules.renderer.drawBoard(board);

      // 显示动画效果
      const currentPlayer = this.modules.state.get('currentPlayer');
      const lastPlayer = currentPlayer === 1 ? 2 : 1; // 切换前的玩家
      this.modules.renderer.animateMove(row, col, lastPlayer);
    }
  },

  /**
   * 处理AI模式落子
   * @param {number} row - 行
   * @param {number} col - 列
   */
  handleAIMove(row, col) {
    // TODO: 实现AI模式落子逻辑
    console.log('AI模式落子:', { row, col });
    this.modules.ui.showMessage('AI模式功能开发中...', 'info', 2000);
  },

  /**
   * 处理联机模式落子
   * @param {number} row - 行
   * @param {number} col - 列
   */
  handleOnlineMove(row, col) {
    // TODO: 实现联机模式落子逻辑
    console.log('联机模式落子:', { row, col });
    this.modules.ui.showMessage('联机模式功能开发中...', 'info', 2000);
  },

  /**
   * 处理落子结果
   * @param {Object} data - 落子数据
   */
  handleMove(data) {
    // 更新游戏信息
    this.updateGameInfo();

    // 如果有获胜连线，高亮显示
    if (data.win && data.winLine) {
      setTimeout(() => {
        this.modules.renderer.highlightWinLine(data.winLine);
      }, 300);
    }
  },

  /**
   * 处理游戏结束
   * @param {Object} data - 游戏结束数据
   */
  handleGameOver(data) {
    const gameMode = this.modules.state.get('gameMode');
    const myColor = this.modules.state.get('myColor');

    // 显示游戏结果
    this.modules.ui.showGameResult({
      winner: data.winner,
      isDraw: data.winner === 0,
      gameMode,
      playerColor: myColor
    });

    // 显示重新开始按钮
    this.modules.ui.showRestartButton();
  },

  /**
   * 处理重置游戏
   */
  handleRestart() {
    console.log('重新开始游戏');

    // 重置状态
    this.modules.state.resetGameState();

    // 重新绘制棋盘
    this.modules.renderer.drawEmptyBoard();

    // 更新游戏信息
    this.updateGameInfo();

    // 隐藏重新开始按钮
    this.modules.ui.hideRestartButton();

    // 显示消息
    this.modules.ui.showMessage('游戏已重新开始', 'success', 2000);
  },

  /**
   * 处理创建房间
   */
  handleCreateRoom() {
    console.log('创建房间');
    this.modules.ui.showMessage('创建房间功能开发中...', 'info', 2000);
    // TODO: 实现创建房间逻辑
  },

  /**
   * 处理加入房间
   * @param {string} roomId - 房间号
   */
  handleJoinRoom(roomId) {
    console.log('加入房间:', roomId);
    this.modules.ui.showMessage(`正在加入房间 ${roomId}...`, 'info', 2000);
    // TODO: 实现加入房间逻辑
  },

  /**
   * 处理状态重置
   * @param {Object} data - 状态数据
   */
  handleReset(data) {
    // 重置游戏核心
    if (this.modules.game) {
      this.modules.game.reset();
    }

    // 重新绘制棋盘
    this.modules.renderer.drawEmptyBoard();
  },

  /**
   * 更新游戏信息显示
   */
  updateGameInfo() {
    const state = this.modules.state.get();
    this.modules.ui.updateGameInfo(state);
  },

  /**
   * 启动应用
   */
  start() {
    console.log('启动应用...');

    // 初始绘制
    this.modules.renderer.drawEmptyBoard();

    // 初始游戏信息
    this.updateGameInfo();

    // 显示欢迎消息
    setTimeout(() => {
      this.modules.ui.showMessage('欢迎来到五子棋对战！', 'success', 3000);
    }, 500);

    // 标记应用已启动
    document.documentElement.setAttribute('data-app-ready', 'true');
  },

  /**
   * 显示错误信息
   * @param {string} message - 错误消息
   */
  showError(message) {
    console.error('应用错误:', message);

    // 尝试使用UI控制器显示错误
    if (this.modules.ui) {
      this.modules.ui.showMessage(message, 'error', 5000);
    } else {
      // 后备方案：直接修改infoBar
      const infoBar = document.getElementById('infoBar');
      if (infoBar) {
        infoBar.textContent = message;
        infoBar.style.color = '#dc3545';
      }
    }
  },

  /**
   * 获取应用状态
   * @returns {Object} 应用状态
   */
  getStatus() {
    return {
      initialized: this.initialized,
      modules: Object.keys(this.modules).filter(key => this.modules[key] !== null),
      gameMode: this.modules.state ? this.modules.state.get('gameMode') : null,
      gameOver: this.modules.state ? this.modules.state.get('gameOver') : null
    };
  },

  /**
   * 销毁应用
   */
  destroy() {
    console.log('销毁应用...');

    // 销毁模块
    if (this.modules.renderer) {
      this.modules.renderer.destroy();
    }

    if (this.modules.ui) {
      this.modules.ui.destroy();
    }

    if (this.modules.socket) {
      this.modules.socket.destroy();
    }

    // 重置状态
    this.modules = {
      state: null,
      renderer: null,
      socket: null,
      ui: null,
      game: null
    };

    this.initialized = false;

    // 移除应用就绪标记
    document.documentElement.removeAttribute('data-app-ready');
  }
};

// 页面加载完成后初始化应用
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    // 延迟初始化以确保所有模块已加载
    setTimeout(() => App.init(), 100);
  });
} else {
  setTimeout(() => App.init(), 100);
}

// 全局导出
window.GomokuApp = App;