/**
 * UI控制器模块
 * 负责DOM操作和用户交互
 */

class UIController {
  /**
   * 创建UI控制器
   * @param {Object} options - 配置选项
   */
  constructor(options = {}) {
    // 默认配置
    this.config = {
      selectors: {
        canvas: '#canvas',
        infoBar: '#infoBar',
        restartBtn: '#restartBtn',
        difficultySelector: '#difficultySelector',
        roomSection: '#roomSection',
        roomInput: '#roomInput',
        createRoomBtn: '#createRoomBtn',
        joinRoomBtn: '#joinRoomBtn',
        modeButtons: '.mode-btn',
        diffButtons: '.diff-btn',
        themeToggle: '#themeToggle'
      },
      ...options
    };

    // DOM元素引用
    this.elements = {};

    // 当前状态
    this.currentMode = 'local';
    this.aiDifficulty = 1;

    // 事件处理器映射
    this.eventHandlers = new Map();

    // 绑定方法
    this.handleModeClick = this.handleModeClick.bind(this);
    this.handleDiffClick = this.handleDiffClick.bind(this);
    this.handleCanvasClick = this.handleCanvasClick.bind(this);
    this.handleRestartClick = this.handleRestartClick.bind(this);
    this.handleCreateRoomClick = this.handleCreateRoomClick.bind(this);
    this.handleJoinRoomClick = this.handleJoinRoomClick.bind(this);
    this.handleRoomInputKeydown = this.handleRoomInputKeydown.bind(this);
  }

  /**
   * 初始化UI控制器
   * @returns {boolean} 是否初始化成功
   */
  init() {
    try {
      // 获取DOM元素
      this.elements.canvas = document.querySelector(this.config.selectors.canvas);
      this.elements.infoBar = document.querySelector(this.config.selectors.infoBar);
      this.elements.restartBtn = document.querySelector(this.config.selectors.restartBtn);
      this.elements.difficultySelector = document.querySelector(this.config.selectors.difficultySelector);
      this.elements.roomSection = document.querySelector(this.config.selectors.roomSection);
      this.elements.roomInput = document.querySelector(this.config.selectors.roomInput);
      this.elements.createRoomBtn = document.querySelector(this.config.selectors.createRoomBtn);
      this.elements.joinRoomBtn = document.querySelector(this.config.selectors.joinRoomBtn);
      this.elements.themeToggle = document.querySelector(this.config.selectors.themeToggle);

      // 验证必需元素
      if (!this.elements.canvas) {
        throw new Error('Canvas元素未找到');
      }

      // 设置事件监听
      this.setupEventListeners();

      // 初始化状态
      this.updateUIVisibility();

      console.log('UI控制器初始化成功');
      return true;
    } catch (error) {
      console.error('UI控制器初始化失败:', error);
      return false;
    }
  }

  /**
   * 设置事件监听
   */
  setupEventListeners() {
    // 模式按钮
    const modeButtons = document.querySelectorAll(this.config.selectors.modeButtons);
    modeButtons.forEach(btn => {
      btn.addEventListener('click', this.handleModeClick);
    });

    // 难度按钮
    const diffButtons = document.querySelectorAll(this.config.selectors.diffButtons);
    diffButtons.forEach(btn => {
      btn.addEventListener('click', this.handleDiffClick);
    });

    // 画布点击
    this.elements.canvas.addEventListener('click', this.handleCanvasClick);

    // 重新开始按钮
    if (this.elements.restartBtn) {
      this.elements.restartBtn.addEventListener('click', this.handleRestartClick);
    }

    // 房间操作按钮
    if (this.elements.createRoomBtn) {
      this.elements.createRoomBtn.addEventListener('click', this.handleCreateRoomClick);
    }

    if (this.elements.joinRoomBtn) {
      this.elements.joinRoomBtn.addEventListener('click', this.handleJoinRoomClick);
    }

    // 房间输入框
    if (this.elements.roomInput) {
      this.elements.roomInput.addEventListener('keydown', this.handleRoomInputKeydown);
    }
  }

  /**
   * 处理模式按钮点击
   * @param {Event} event
   */
  handleModeClick(event) {
    const button = event.currentTarget;
    const mode = button.dataset.mode;

    if (!mode) return;

    // 更新按钮状态
    const modeButtons = document.querySelectorAll(this.config.selectors.modeButtons);
    modeButtons.forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');

    // 更新当前模式
    this.currentMode = mode;

    // 更新UI可见性
    this.updateUIVisibility();

    // 触发事件
    this.emitEvent('modechange', { mode });
  }

  /**
   * 处理难度按钮点击
   * @param {Event} event
   */
  handleDiffClick(event) {
    const button = event.currentTarget;
    const difficulty = parseInt(button.dataset.diff, 10);

    if (isNaN(difficulty) || difficulty < 1 || difficulty > 3) return;

    // 更新按钮状态
    const diffButtons = document.querySelectorAll(this.config.selectors.diffButtons);
    diffButtons.forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');

    // 更新难度
    this.aiDifficulty = difficulty;

    // 触发事件
    this.emitEvent('difficultychange', { difficulty });
  }

  /**
   * 处理画布点击
   * @param {Event} event
   */
  handleCanvasClick(event) {
    const rect = this.elements.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    // 触发事件
    this.emitEvent('canvasclick', { x, y, event });
  }

  /**
   * 处理重新开始按钮点击
   * @param {Event} event
   */
  handleRestartClick(event) {
    this.emitEvent('restartclick', {});
  }

  /**
   * 处理创建房间按钮点击
   */
  handleCreateRoomClick() {
    this.emitEvent('createroomclick', {});
  }

  /**
   * 处理加入房间按钮点击
   */
  handleJoinRoomClick() {
    const roomId = this.getRoomInputValue();
    if (!roomId) {
      this.showMessage('请输入房间号', 'warning');
      return;
    }

    this.emitEvent('joinroomclick', { roomId });
  }

  /**
   * 处理房间输入框按键
   * @param {KeyboardEvent} event
   */
  handleRoomInputKeydown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.handleJoinRoomClick();
    }
  }

  /**
   * 更新UI可见性
   */
  updateUIVisibility() {
    // 难度选择器
    if (this.elements.difficultySelector) {
      if (this.currentMode === 'ai') {
        this.elements.difficultySelector.style.display = 'flex';
      } else {
        this.elements.difficultySelector.style.display = 'none';
      }
    }

    // 房间区域
    if (this.elements.roomSection) {
      if (this.currentMode === 'online') {
        this.elements.roomSection.style.display = 'block';
      } else {
        this.elements.roomSection.style.display = 'none';
      }
    }

    // 重新开始按钮
    if (this.elements.restartBtn) {
      this.elements.restartBtn.style.display = 'none';
    }
  }

  /**
   * 显示消息
   * @param {string} message - 消息内容
   * @param {string} type - 消息类型 ('info' | 'success' | 'warning' | 'error')
   * @param {number} duration - 自动消失时间（毫秒，0表示不自动消失）
   */
  showMessage(message, type = 'info', duration = 3000) {
    if (!this.elements.infoBar) return;

    // 设置消息内容和类型
    this.elements.infoBar.textContent = message;

    // 移除所有类型类
    this.elements.infoBar.classList.remove('info', 'success', 'warning', 'error');

    // 添加当前类型类
    if (type && type !== 'info') {
      this.elements.infoBar.classList.add(type);
    }

    // 自动消失
    if (duration > 0) {
      setTimeout(() => {
        if (this.elements.infoBar.textContent === message) {
          this.clearMessage();
        }
      }, duration);
    }
  }

  /**
   * 清除消息
   */
  clearMessage() {
    if (!this.elements.infoBar) return;

    this.elements.infoBar.textContent = '';
    this.elements.infoBar.classList.remove('info', 'success', 'warning', 'error');
  }

  /**
   * 更新游戏状态显示
   * @param {Object} state - 游戏状态
   */
  updateGameInfo(state) {
    if (!this.elements.infoBar) return;

    const { gameMode, currentPlayer, gameOver, myColor } = state;

    if (gameOver) {
      // 游戏结束状态在外部处理
      return;
    }

    let message = '';

    switch (gameMode) {
      case 'local':
        message = `当前：${currentPlayer === 1 ? '黑方' : '白方'}落子`;
        break;

      case 'ai':
        if (currentPlayer === 1) {
          message = '你的回合（黑方）';
        } else {
          message = 'AI思考中...';
        }
        break;

      case 'online':
        if (myColor === null) {
          message = '等待连接...';
        } else {
          const isMyTurn = (currentPlayer === 1 && myColor === 'black') ||
                          (currentPlayer === 2 && myColor === 'white');
          message = isMyTurn ? '你的回合' : '对方回合';
        }
        break;

      default:
        message = '选择游戏模式开始';
    }

    this.elements.infoBar.textContent = message;
  }

  /**
   * 显示游戏结果
   * @param {Object} result - 游戏结果
   */
  showGameResult(result) {
    if (!this.elements.infoBar || !this.elements.restartBtn) return;

    const { winner, isDraw, playerColor } = result;

    let message = '';

    if (isDraw) {
      message = '平局！';
    } else if (winner === 1) {
      message = '黑方获胜！';
    } else if (winner === 2) {
      message = '白方获胜！';
    }

    // 联机模式下添加玩家信息
    if (result.gameMode === 'online' && playerColor) {
      const isMe = (winner === 1 && playerColor === 'black') ||
                   (winner === 2 && playerColor === 'white');
      message = isMe ? `你赢了！(${winner === 1 ? '黑方' : '白方'})` : message;
    }

    // AI模式
    if (result.gameMode === 'ai') {
      if (winner === 1) {
        message = '你赢了！';
      } else if (winner === 2) {
        message = 'AI赢了！';
      }
    }

    this.elements.infoBar.textContent = message;
    this.elements.restartBtn.style.display = 'block';
  }

  /**
   * 显示重新开始按钮
   */
  showRestartButton() {
    if (this.elements.restartBtn) {
      this.elements.restartBtn.style.display = 'block';
    }
  }

  /**
   * 隐藏重新开始按钮
   */
  hideRestartButton() {
    if (this.elements.restartBtn) {
      this.elements.restartBtn.style.display = 'none';
    }
  }

  /**
   * 设置房间号
   * @param {string} roomId - 房间号
   */
  setRoomId(roomId) {
    if (this.elements.roomInput) {
      this.elements.roomInput.value = roomId;
    }
  }

  /**
   * 获取房间输入值
   * @returns {string} 房间号
   */
  getRoomInputValue() {
    return this.elements.roomInput ? this.elements.roomInput.value.trim() : '';
  }

  /**
   * 清空房间输入
   */
  clearRoomInput() {
    if (this.elements.roomInput) {
      this.elements.roomInput.value = '';
    }
  }

  /**
   * 设置按钮状态
   * @param {string} buttonId - 按钮ID
   * @param {boolean} enabled - 是否启用
   * @param {string} text - 按钮文本（可选）
   */
  setButtonState(buttonId, enabled, text = null) {
    const button = document.getElementById(buttonId);
    if (!button) return;

    button.disabled = !enabled;

    if (text !== null) {
      button.textContent = text;
    }
  }

  /**
   * 显示加载状态
   * @param {boolean} show - 是否显示
   * @param {string} message - 加载消息
   */
  showLoading(show = true, message = '加载中...') {
    if (!this.elements.infoBar) return;

    if (show) {
      this.elements.infoBar.innerHTML = `<span class="loading"></span> ${message}`;
      this.elements.infoBar.classList.add('info');
    } else {
      this.clearMessage();
    }
  }

  /**
   * 注册事件监听器
   * @param {string} event - 事件名称
   * @param {Function} handler - 事件处理器
   */
  on(event, handler) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);
  }

  /**
   * 移除事件监听器
   * @param {string} event - 事件名称
   * @param {Function} handler - 要移除的处理器（可选）
   */
  off(event, handler) {
    const handlers = this.eventHandlers.get(event);
    if (!handlers) return;

    if (handler) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    } else {
      this.eventHandlers.delete(event);
    }
  }

  /**
   * 触发事件
   * @param {string} event - 事件名称
   * @param {*} data - 事件数据
   */
  emitEvent(event, data) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(data);
        } catch (err) {
          console.error(`UI事件处理器错误 (${event}):`, err);
        }
      });
    }

    // 同时触发DOM事件
    const customEvent = new CustomEvent(`ui:${event}`, { detail: data });
    document.dispatchEvent(customEvent);
  }

  /**
   * 销毁UI控制器
   */
  destroy() {
    // 移除事件监听
    const modeButtons = document.querySelectorAll(this.config.selectors.modeButtons);
    modeButtons.forEach(btn => {
      btn.removeEventListener('click', this.handleModeClick);
    });

    const diffButtons = document.querySelectorAll(this.config.selectors.diffButtons);
    diffButtons.forEach(btn => {
      btn.removeEventListener('click', this.handleDiffClick);
    });

    if (this.elements.canvas) {
      this.elements.canvas.removeEventListener('click', this.handleCanvasClick);
    }

    if (this.elements.restartBtn) {
      this.elements.restartBtn.removeEventListener('click', this.handleRestartClick);
    }

    if (this.elements.createRoomBtn) {
      this.elements.createRoomBtn.removeEventListener('click', this.handleCreateRoomClick);
    }

    if (this.elements.joinRoomBtn) {
      this.elements.joinRoomBtn.removeEventListener('click', this.handleJoinRoomClick);
    }

    if (this.elements.roomInput) {
      this.elements.roomInput.removeEventListener('keydown', this.handleRoomInputKeydown);
    }

    // 清理事件处理器
    this.eventHandlers.clear();

    // 清理元素引用
    this.elements = {};
  }
}

// 全局导出
window.UIController = UIController;