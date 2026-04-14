# 五子棋对战系统 v1.0.5

基于 Node.js + 仓颉语言的混合架构五子棋游戏系统。

## 技术栈

- **前端**: HTML5 Canvas + 原生 JavaScript + Socket.IO Client
- **后端**: Node.js + Express + Socket.IO
- **游戏引擎**: 仓颉语言 (AI 算法 + 胜负判断)

## 功能特性

### 1. 本地双人对战
- 黑白双方轮流落子
- 实时胜负判断
- 支持重新开始

### 2. 人机对战
- 三种 AI 难度：
  - **简单**: 随机落子策略
  - **中等**: 攻防评分算法
  - **困难**: 必胜点检测 + 高级评估
- 玩家执黑先手，AI 执白

### 3. 联机对战
- 房间系统（8位房间码）
- 实时同步棋盘状态
- 断线检测

## 项目结构

```
chess/
├── frontend/                 # 前端服务
│   ├── server.js            # Express 静态服务器 (端口 5467)
│   ├── public/
│   │   ├── index.html       # 游戏界面
│   │   └── game.js          # 前端逻辑
│   └── package.json
│
├── backend/                  # 后端服务
│   ├── server.js            # WebSocket + HTTP API (端口 8647)
│   ├── cangjie-engine/      # 仓颉游戏引擎
│   │   ├── src/
│   │   │   └── main.cj      # 游戏逻辑实现
│   │   ├── target/
│   │   │   └── release/
│   │   │       └── bin/
│   │   │           └── main.exe  # 编译后的可执行文件
│   │   └── cjpm.toml
│   └── package.json
│
├── start.bat                # Windows 启动脚本
├── start.sh                 # Linux 启动脚本
└── README.md
```

## 快速开始

### 环境要求

- Node.js >= 16.x
- 仓颉编译器 (cjpm)

### Windows

双击运行 `start.bat`

### Linux

```bash
chmod +x start.sh
./start.sh
```

### 手动启动

1. **编译仓颉引擎**
```bash
cd backend/cangjie-engine
cjpm build
cd ../..
```

2. **安装依赖**
```bash
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

3. **启动后端**
```bash
cd backend
node server.js
```

4. **启动前端**（新终端）
```bash
cd frontend
node server.js
```

5. **访问游戏**
打开浏览器访问: http://localhost:5467

## 部署到生产环境

### 1. 修改域名配置

**前端配置** (`frontend/server.js`):
```javascript
const API_BASE_URL = "http://chess.endermite.cn"
const WS_BASE_URL = "http://chess.endermite.cn"
```

**后端配置** (`backend/server.js`):
```javascript
const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main'  // Linux
```

### 2. 编译 Linux 版本

在 Linux 服务器上重新编译仓颉引擎：
```bash
cd backend/cangjie-engine
cjpm build
```

### 3. 使用 PM2 管理进程

```bash
# 安装 PM2
npm install -g pm2

# 启动后端
cd backend
pm2 start server.js --name gomoku-backend

# 启动前端
cd frontend
pm2 start server.js --name gomoku-frontend

# 保存配置
pm2 save
pm2 startup
```

### 4. Nginx 反向代理

```nginx
server {
    listen 80;
    server_name chess.endermite.cn;

    # 前端静态资源
    location / {
        proxy_pass http://localhost:5467;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # 后端 API 和 WebSocket
    location /api/ {
        proxy_pass http://localhost:8647;
    }

    location /socket.io/ {
        proxy_pass http://localhost:8647;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

## API 文档

### HTTP API

#### 创建房间
```
POST /api/room/create
Content-Type: application/json

{
  "mode": "pvp" | "ai",
  "difficulty": 1 | 2 | 3  // AI 模式时有效
}

Response:
{
  "success": true,
  "roomId": "562EE556"
}
```

### WebSocket 事件

#### 客户端 -> 服务器

- `join`: 加入房间
  ```javascript
  socket.emit('join', { room: 'ROOM_ID', color: 'black' | 'white' })
  ```

- `move`: 落子
  ```javascript
  socket.emit('move', { row: 7, col: 7 })
  ```

- `restart`: 重新开始
  ```javascript
  socket.emit('restart')
  ```

#### 服务器 -> 客户端

- `waiting`: 等待对手加入
- `start`: 游戏开始
  ```javascript
  { board: Array<Array<number>>, currentPlayer: 1 | 2 }
  ```

- `state`: 棋盘状态更新
  ```javascript
  {
    board: Array<Array<number>>,
    currentPlayer: 1 | 2,
    gameOver: boolean,
    winner?: 0 | 1 | 2  // 0=平局, 1=黑方, 2=白方
  }
  ```

- `error`: 错误信息
- `disconnect`: 对手断开连接

## 仓颉引擎接口

### checkWin - 胜负判断
```bash
./main.exe checkWin '{"board":[[...]],"row":7,"col":7,"player":1}'

Response:
{"win": true | false}
```

### aiMove - AI 落子
```bash
./main.exe aiMove '{"board":[[...]],"difficulty":2}'

Response:
{"row": 7, "col": 7}
```

## 开发说明

### 前端修改
- 修改 `frontend/public/game.js` 和 `index.html`
- 无需重启，刷新浏览器即可

### 后端修改
- 修改 `backend/server.js`
- 重启 Node.js 服务

### 仓颉引擎修改
- 修改 `backend/cangjie-engine/src/main.cj`
- 重新编译: `cd backend/cangjie-engine && cjpm build`
- 重启后端服务

## 常见问题

### 1. 端口被占用
修改 `frontend/server.js` 和 `backend/server.js` 中的 `PORT` 常量

### 2. 仓颉编译失败
确保已安装仓颉编译器: `cjpm --version`

### 3. WebSocket 连接失败
检查防火墙是否开放 8647 端口

## 版本历史

- **v1.0.5** (2026-04-14)
  - 初始版本
  - 实现三种游戏模式
  - 混合架构：Node.js + 仓颉

## 许可证

MIT License

## 作者

开发者: [Your Name]
联系方式: [Your Email]
