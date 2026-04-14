/**
 * Socket.IO客户端模块
 * 负责网络通信，封装Socket.IO接口
 */

class SocketClient {
  /**
   * 创建Socket客户端
   * @param {Object} options - 配置选项
   */
  constructor(options = {}) {
    // 默认配置
    this.config = {
      wsBaseUrl: WS_BASE_URL || 'http://localhost:8647',
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      ...options
    };

    // Socket.IO实例
    this.socket = null;

    // 连接状态
    this.isConnected = false;
    this.isConnecting = false;

    // 事件处理器映射
    this.eventHandlers = new Map();

    // 房间信息
    this.roomId = null;
    this.color = null;

    // 自动重连定时器
    this.reconnectTimer = null;

    // 绑定方法
    this.handleConnect = this.handleConnect.bind(this);
    this.handleDisconnect = this.handleDisconnect.bind(this);
    this.handleConnectError = this.handleConnectError.bind(this);
    this.handleError = this.handleError.bind(this);
  }

  /**
   * 连接到服务器
   * @param {Object} options - 连接选项
   * @returns {Promise} 连接Promise
   */
  connect(options = {}) {
    return new Promise((resolve, reject) => {
      if (this.isConnected) {
        resolve(this.socket);
        return;
      }

      if (this.isConnecting) {
        reject(new Error('正在连接中，请稍候'));
        return;
      }

      this.isConnecting = true;

      try {
        // 合并配置
        const socketOptions = {
          path: this.config.path,
          transports: this.config.transports,
          reconnection: this.config.reconnection,
          reconnectionAttempts: this.config.reconnectionAttempts,
          reconnectionDelay: this.config.reconnectionDelay,
          query: options.query || {},
          ...options
        };

        console.log('正在连接到Socket.IO服务器:', this.config.wsBaseUrl);

        // 创建Socket.IO连接
        this.socket = io(this.config.wsBaseUrl, socketOptions);

        // 设置基础事件监听
        this.setupBaseListeners();

        // 等待连接成功
        const onConnect = () => {
          this.socket.off('connect', onConnect);
          this.socket.off('connect_error', onConnectError);
          resolve(this.socket);
        };

        const onConnectError = (err) => {
          this.socket.off('connect', onConnect);
          this.socket.off('connect_error', onConnectError);
          reject(err);
        };

        this.socket.on('connect', onConnect);
        this.socket.on('connect_error', onConnectError);

        // 设置超时
        setTimeout(() => {
          if (!this.isConnected) {
            this.socket.off('connect', onConnect);
            this.socket.off('connect_error', onConnectError);
            reject(new Error('连接超时'));
          }
        }, 10000);

      } catch (err) {
        this.isConnecting = false;
        reject(err);
      }
    });
  }

  /**
   * 设置基础事件监听
   */
  setupBaseListeners() {
    if (!this.socket) return;

    // 连接事件
    this.socket.on('connect', this.handleConnect);
    this.socket.on('disconnect', this.handleDisconnect);
    this.socket.on('connect_error', this.handleConnectError);
    this.socket.on('error', this.handleError);

    // 自动重连监听
    this.socket.on('reconnect', () => {
      console.log('Socket.IO已重新连接');
      this.emitEvent('reconnect', { socketId: this.socket.id });
    });

    this.socket.on('reconnect_error', (error) => {
      console.error('Socket.IO重新连接错误:', error);
      this.emitEvent('reconnect_error', { error });
    });

    this.socket.on('reconnect_failed', () => {
      console.error('Socket.IO重新连接失败');
      this.emitEvent('reconnect_failed', {});
    });
  }

  /**
   * 处理连接成功
   */
  handleConnect() {
    console.log('Socket.IO连接成功，ID:', this.socket.id);
    this.isConnected = true;
    this.isConnecting = false;
    this.emitEvent('connect', { socketId: this.socket.id });
  }

  /**
   * 处理断开连接
   * @param {string} reason - 断开原因
   */
  handleDisconnect(reason) {
    console.log('Socket.IO断开连接，原因:', reason);
    this.isConnected = false;
    this.emitEvent('disconnect', { reason });
  }

  /**
   * 处理连接错误
   * @param {Error} error - 错误对象
   */
  handleConnectError(error) {
    console.error('Socket.IO连接错误:', error.message);
    this.isConnecting = false;
    this.emitEvent('connect_error', { error });
  }

  /**
   * 处理错误
   * @param {Object} error - 错误对象
   */
  handleError(error) {
    console.error('Socket.IO错误:', error);
    this.emitEvent('error', { error });
  }

  /**
   * 加入房间
   * @param {string} roomId - 房间ID
   * @param {string} color - 颜色 ('black' | 'white')
   * @returns {Promise} 加入房间Promise
   */
  joinRoom(roomId, color) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected || !this.socket) {
        reject(new Error('Socket未连接'));
        return;
      }

      if (!roomId) {
        reject(new Error('房间号不能为空'));
        return;
      }

      this.roomId = roomId;
      this.color = color;

      console.log(`加入房间: ${roomId}, 颜色: ${color}`);

      // 发送加入房间事件
      this.socket.emit('join', { room: roomId, color }, (response) => {
        if (response && response.success) {
          resolve(response);
        } else {
          reject(new Error(response?.message || '加入房间失败'));
        }
      });

      // 设置超时
      setTimeout(() => {
        reject(new Error('加入房间超时'));
      }, 5000);
    });
  }

  /**
   * 发送落子
   * @param {number} row - 行 (0-14)
   * @param {number} col - 列 (0-14)
   * @returns {Promise} 发送Promise
   */
  sendMove(row, col) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected || !this.socket) {
        reject(new Error('Socket未连接'));
        return;
      }

      if (row === undefined || col === undefined) {
        reject(new Error('落子位置不能为空'));
        return;
      }

      console.log(`发送落子: (${row}, ${col})`);

      this.socket.emit('move', { row, col }, (response) => {
        if (response && response.success) {
          resolve(response);
        } else {
          reject(new Error(response?.message || '落子失败'));
        }
      });

      // 设置超时
      setTimeout(() => {
        reject(new Error('落子发送超时'));
      }, 5000);
    });
  }

  /**
   * 发送重新开始请求
   * @returns {Promise} 发送Promise
   */
  sendRestart() {
    return new Promise((resolve, reject) => {
      if (!this.isConnected || !this.socket) {
        reject(new Error('Socket未连接'));
        return;
      }

      console.log('发送重新开始请求');

      this.socket.emit('restart', {}, (response) => {
        if (response && response.success) {
          resolve(response);
        } else {
          reject(new Error(response?.message || '重新开始失败'));
        }
      });

      // 设置超时
      setTimeout(() => {
        reject(new Error('重新开始请求超时'));
      }, 5000);
    });
  }

  /**
   * 注册事件监听器
   * @param {string} event - 事件名称
   * @param {Function} handler - 事件处理器
   */
  on(event, handler) {
    if (!this.socket) {
      console.warn(`尝试注册事件监听器但Socket未初始化: ${event}`);
      return;
    }

    // 保存处理器
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);

    // 注册Socket.IO监听器
    this.socket.on(event, handler);
  }

  /**
   * 移除事件监听器
   * @param {string} event - 事件名称
   * @param {Function} handler - 要移除的处理器（可选，不提供则移除所有）
   */
  off(event, handler) {
    if (!this.socket) return;

    if (handler) {
      // 移除特定处理器
      const handlers = this.eventHandlers.get(event);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
          this.socket.off(event, handler);
        }
      }
    } else {
      // 移除所有处理器
      const handlers = this.eventHandlers.get(event);
      if (handlers) {
        handlers.forEach(h => this.socket.off(event, h));
        this.eventHandlers.delete(event);
      }
    }
  }

  /**
   * 发射自定义事件
   * @param {string} event - 事件名称
   * @param {*} data - 事件数据
   */
  emitEvent(event, data) {
    // 触发DOM事件
    const customEvent = new CustomEvent(`socket:${event}`, { detail: data });
    document.dispatchEvent(customEvent);
  }

  /**
   * 断开连接
   */
  disconnect() {
    if (this.socket) {
      console.log('手动断开Socket.IO连接');
      this.socket.disconnect();
    }

    // 清理状态
    this.isConnected = false;
    this.isConnecting = false;
    this.socket = null;
    this.roomId = null;
    this.color = null;

    // 清理事件处理器
    this.eventHandlers.clear();

    // 清理重连定时器
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * 获取连接状态
   * @returns {Object} 状态对象
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      socketId: this.socket?.id || null,
      roomId: this.roomId,
      color: this.color
    };
  }

  /**
   * 销毁客户端
   */
  destroy() {
    this.disconnect();
    this.eventHandlers.clear();
  }
}

// 全局导出
window.SocketClient = SocketClient;