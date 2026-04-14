# 五子棋项目技术文档 v1.0.5

## 项目概述

基于 **Node.js + 仓颉语言** 的混合架构五子棋游戏系统，支持本地双人、人机对战、联机对战三种模式。

---

## 目录结构

```
chess/
├── frontend/                          # 前端服务
│   ├── server.js                      # Express静态服务器（端口5467）
│   ├── public/
│   │   ├── index.html                 # 游戏界面
│   │   └── game.js                    # 前端逻辑
│   └── package.json
│
└── backend/                           # 后端服务
    ├── server.js                      # WebSocket + HTTP API（端口8647）
    ├── cangjie-engine/                # 仓颉游戏引擎
    │   └── target/release/bin/
    │       └── main.exe               # 编译后的可执行文件（已完成，无需修改）
    └── package.json
```

---

## 核心架构

### 1. 前端（frontend/）

**技术栈**: HTML5 Canvas + 原生 JavaScript + Socket.IO Client

**配置文件**: `frontend/server.js`
```javascript
const API_BASE_URL = "http://localhost:8647"  // 后端API地址
const WS_BASE_URL = "http://localhost:8647"   // WebSocket地址
const PORT = 5467                              // 前端服务端口
```

**核心文件**: `frontend/public/game.js`

**全局状态**:
```javascript
const BOARD_SIZE = 15
const EMPTY = 0, BLACK = 1, WHITE = 2
let gameMode = 'local' | 'ai' | 'online'
let aiDifficulty = 1 | 2 | 3
let currentPlayer = BLACK | WHITE
let board = []  // 15x15二维数组
let gameOver = false
let myColor = null  // 联机模式：'black' | 'white'
let roomId = null
let socket = null  // Socket.IO实例
```

**核心函数**:
- `initBoard()`: 初始化15x15空棋盘
- `drawBoard()`: Canvas绘制棋盘和棋子
- `makeMove(row, col)`: 本地落子逻辑（仅用于本地双人和联机模式的前端验证）
- `checkWin(row, col, player)`: 前端胜负判断（四方向检测五子连珠）

**三种游戏模式实现**:

#### 本地双人模式
```javascript
function startLocalMode() {
    initBoard()
    // 纯前端逻辑，无网络通信
}
```

#### 人机对战模式
```javascript
async function startAIMode() {
    // 1. 创建AI房间
    const response = await fetch(`${API_BASE_URL}/api/room/create`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'ai', difficulty: aiDifficulty })
    })

    // 2. 连接WebSocket（关键配置）
    socket = io(WS_BASE_URL, {
        path: "/socket.io/",
        transports: ["websocket", "polling"]
    })

    // 3. 加入房间
    socket.emit('join', { room: roomId, color: 'black' })

    // 4. 监听状态更新
    socket.on('state', (msg) => {
        board = msg.board
        currentPlayer = msg.currentPlayer
        // AI落子后自动更新棋盘
    })
}

// 玩家落子
function sendAIMove(row, col) {
    socket.emit('move', { row, col })
}
```

#### 联机对战模式
```javascript
async function createRoom() {
    // 创建PVP房间
    const response = await fetch(`${API_BASE_URL}/api/room/create`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'pvp' })
    })
    connectWebSocket('black')  // 创建者执黑
}

async function joinRoom() {
    const roomId = roomInput.value
    connectWebSocket('white')  // 加入者执白
}

function connectWebSocket(color) {
    socket = io(WS_BASE_URL, {
        path: "/socket.io/",
        transports: ["websocket", "polling"]
    })

    socket.emit('join', { room: roomId, color })

    socket.on('waiting', () => { /* 等待对手 */ })
    socket.on('start', () => { /* 游戏开始 */ })
    socket.on('state', (msg) => { /* 同步棋盘 */ })
    socket.on('opponentLeft', () => { /* 对手离开 */ })
}

function sendMove(row, col) {
    socket.emit('move', { row, col })
}
```

---

### 2. 后端（backend/）

**技术栈**: Node.js + Express + Socket.IO + 仓颉引擎

**配置文件**: `backend/server.js`
```javascript
const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main.exe'  // Windows
// const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main'  // Linux
const PORT = 8647
```

**数据结构**:
```javascript
const rooms = new Map()  // roomId -> RoomData

// RoomData 结构
{
    mode: 'pvp' | 'ai',
    difficulty: 1 | 2 | 3,  // AI难度
    players: [{ id: socketId, color: 'black'|'white' }],
    board: Array<Array<number>>,  // 15x15，0=空 1=黑 2=白
    currentPlayer: 1 | 2,  // 1=黑方 2=白方
    gameOver: boolean
}
```

**核心函数**:

#### 调用仓颉引擎
```javascript
function callCangjieEngine(action, data) {
    return new Promise((resolve, reject) => {
        const child = spawn(CANGJIE_EXECUTABLE, [action, JSON.stringify(data)])
        // 收集stdout并解析JSON
        // 返回: { win: boolean } 或 { row: number, col: number }
    })
}
```

---

## API 接口文档

### HTTP API

#### 创建房间
```http
POST /api/room/create
Content-Type: application/json

Request Body:
{
  "mode": "pvp" | "ai",
  "difficulty": 1 | 2 | 3  // AI模式时必填
}

Response:
{
  "success": true,
  "roomId": "0E018CB8"  // 8位十六进制房间号
}
```

---

### WebSocket 事件

#### 客户端 → 服务器

**1. join - 加入房间**
```javascript
socket.emit('join', {
    room: "0E018CB8",
    color: "black" | "white"
})
```

**2. move - 落子**
```javascript
socket.emit('move', {
    row: 7,    // 0-14
    col: 7     // 0-14
})
```

**3. restart - 重新开始**
```javascript
socket.emit('restart')
```

#### 服务器 → 客户端

**1. waiting - 等待对手**
```javascript
socket.on('waiting', () => {
    // PVP模式：第一个玩家加入后等待第二个玩家
})
```

**2. start - 游戏开始**
```javascript
socket.on('start', (data) => {
    // data: { board: Array<Array<number>>, currentPlayer: 1|2 }
})
```

**3. state - 状态更新**
```javascript
socket.on('state', (data) => {
    // data: {
    //   board: Array<Array<number>>,
    //   currentPlayer: 1|2,
    //   gameOver: boolean,
    //   winner?: 0|1|2  // 0=平局 1=黑方 2=白方
    // }
})
```

**4. error - 错误信息**
```javascript
socket.on('error', (data) => {
    // data: { message: string }
})
```

**5. opponentLeft - 对手离开**
```javascript
socket.on('opponentLeft', (data) => {
    // data: { message: string }
})
```

---

## 仓颉引擎接口

**可执行文件路径**: `backend/cangjie-engine/target/release/bin/main.exe`（Windows）

**调用方式**: 命令行参数传递

### 1. checkWin - 胜负判断

**命令**:
```bash
./main.exe checkWin '{"board":[[...]],"row":7,"col":7,"player":1}'
```

**参数**:
```json
{
  "board": [[0,0,...], [0,1,...], ...],  // 15x15二维数组
  "row": 7,                               // 最后落子行（0-14）
  "col": 7,                               // 最后落子列（0-14）
  "player": 1                             // 1=黑方 2=白方
}
```

**返回**:
```json
{"win": true}   // 或 {"win": false}
```

### 2. aiMove - AI落子

**命令**:
```bash
./main.exe aiMove '{"board":[[...]],"difficulty":3}'
```

**参数**:
```json
{
  "board": [[0,0,...], [0,1,...], ...],  // 15x15二维数组
  "difficulty": 3                         // 1=简单 2=中等 3=困难
}
```

**返回**:
```json
{"row": 7, "col": 7}
```

**AI难度说明**:
- **简单(1)**: 随机选择邻近空位
- **中等(2)**: 基于位置评分（进攻+防守×2）
- **困难(3)**: 必胜点检测 + 综合评估（进攻×3+防守×2）

---

## 游戏逻辑流程

### 人机对战流程

```
1. 前端: 点击"人机对战" → startAIMode()
2. 前端: POST /api/room/create { mode: 'ai', difficulty: 2 }
3. 后端: 创建房间，返回 roomId
4. 前端: 连接WebSocket，emit('join', { room, color: 'black' })
5. 后端: emit('start', { board, currentPlayer: 1 })
6. 玩家: 点击棋盘 → emit('move', { row, col })
7. 后端:
   - 落子到 board[row][col] = 1
   - 调用仓颉: checkWin() 检查玩家是否获胜
   - 如果未结束，切换到 currentPlayer = 2
   - 调用仓颉: aiMove() 获取AI落子位置
   - 落子到 board[aiRow][aiCol] = 2
   - 调用仓颉: checkWin() 检查AI是否获胜
   - 切换回 currentPlayer = 1
   - emit('state', { board, currentPlayer, gameOver, winner })
8. 前端: 接收 state 事件，更新棋盘显示
```

### 联机对战流程

```
1. 玩家A: 点击"创建房间" → POST /api/room/create { mode: 'pvp' }
2. 后端: 返回 roomId = "0E018CB8"
3. 玩家A: 连接WebSocket，emit('join', { room, color: 'black' })
4. 后端: emit('waiting')
5. 玩家B: 输入房间号，emit('join', { room, color: 'white' })
6. 后端: emit('start') 给双方
7. 玩家A: emit('move', { row, col })
8. 后端:
   - 验证轮次（currentPlayer === 1）
   - 落子，调用仓颉 checkWin()
   - 切换玩家，emit('state') 给双方
9. 玩家B: 接收 state，轮到自己落子
```

---

## 部署配置

### 本地开发

**启动后端**:
```bash
cd backend
node server.js
# 输出: 五子棋后端服务运行在: http://localhost:8647
```

**启动前端**:
```bash
cd frontend
node server.js
# 输出: 前端服务: http://localhost:5467
```

**访问**: http://localhost:5467

### 生产环境部署

**1. 修改域名配置**

`frontend/server.js`:
```javascript
const API_BASE_URL = "https://chess.endermite.cn"
const WS_BASE_URL = "https://chess.endermite.cn"
```

`backend/server.js`:
```javascript
const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main'  // Linux
```

**2. 使用PM2管理进程**
```bash
pm2 start backend/server.js --name gomoku-backend
pm2 start frontend/server.js --name gomoku-frontend
pm2 save
```

**3. Nginx反向代理**
```nginx
server {
    listen 80;
    server_name chess.endermite.cn;

    location / {
        proxy_pass http://localhost:5467;
    }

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

---

## 关键技术点

### Socket.IO 连接配置

**必须包含以下参数**（否则会出现 transport error）:
```javascript
socket = io(WS_BASE_URL, {
    path: "/socket.io/",
    transports: ["websocket", "polling"]
})
```

### 房间管理

- 房间ID: 8位十六进制（`randomBytes(4).toString('hex').toUpperCase()`）
- 房间存储: `Map<roomId, RoomData>`
- 房间清理: 所有玩家断开后自动删除

### 棋盘坐标系

- 数组索引: `board[row][col]`，row和col均为0-14
- Canvas坐标: `x = CELL_SIZE + col * CELL_SIZE`, `y = CELL_SIZE + row * CELL_SIZE`
- 棋子值: 0=空, 1=黑方, 2=白方

---

## 常见问题

### 1. WebSocket连接失败
- 检查 `path: "/socket.io/"` 和 `transports` 参数是否正确
- 确认后端服务已启动（端口8647）

### 2. AI不响应
- 检查仓颉可执行文件路径是否正确
- Windows: `./cangjie-engine/target/release/bin/main.exe`
- Linux: `./cangjie-engine/target/release/bin/main`

### 3. 端口被占用
```bash
# Windows
netstat -ano | findstr :8647
taskkill /PID <PID> /F

# Linux
lsof -i :8647
kill -9 <PID>
```

---

## 扩展开发指南

### 添加新功能时的注意事项

1. **前端修改**: 编辑 `frontend/public/game.js` 或 `index.html`，刷新浏览器即可
2. **后端修改**: 编辑 `backend/server.js`，需重启Node.js服务
3. **仓颉引擎**: **已完成，无需修改**。如需调整AI逻辑，直接使用现有的 `main.exe`

### 房间数据扩展

如需添加新字段到房间数据：
```javascript
rooms.set(roomId, {
    mode: 'pvp',
    // ... 现有字段
    newField: value  // 新增字段
})
```

### WebSocket事件扩展

添加新的Socket事件：
```javascript
// 后端
socket.on('newEvent', (data) => {
    // 处理逻辑
    io.to(currentRoom).emit('newResponse', result)
})

// 前端
socket.on('newResponse', (data) => {
    // 处理响应
})
```

---

## 版本信息

- **版本**: v1.0.5
- **日期**: 2026-04-14
- **架构**: Node.js + 仓颉混合架构
- **仓颉引擎**: 已编译完成，位于 `backend/cangjie-engine/target/release/bin/main.exe`
