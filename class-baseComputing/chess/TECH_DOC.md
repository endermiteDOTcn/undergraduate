# 五子棋项目技术文档 v2.1.0

## 项目概述

基于 **Node.js + 仓颉语言** 的混合架构五子棋游戏系统，支持本地双人、人机对战、联机对战三种模式。

---

## 目录结构

```
chess/
├── frontend/                            # 前端服务
│   ├── server.js                        # Express静态服务器（端口5467）
│   ├── public/
│   │   ├── index.html                   # 前端主页面（重构后的现代化UI）
│   │   ├── game.js                      # 棋盘与模式切换核心逻辑
│   │   ├── styles/
│   │   │   ├── main.css                # 主样式（设计令牌 + 组件样式 + 动效）
│   │   │   ├── themes.css              # 深浅主题变量与过渡
│   │   │   └── responsive.css          # 响应式布局与触屏优化
│   │   └── js/modules/
│   │       ├── auth-manager.js         # 用户认证 + 社交socket + 邀请弹窗
│   │       ├── friends-manager.js      # 好友关系与邀请接口
│   │       ├── stats-manager.js        # 战绩查询与格式化
│   │       ├── profile-manager.js      # 个人主页与列表渲染
│   │       └── theme-manager.js        # 深浅主题切换
│   └── package.json
└── backend/                             # 后端服务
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

**配置文件**: 由前端服务器动态提供 `/config.js`
```javascript
// 前端服务器 (frontend/server.js) 动态生成配置
const API_BASE_URL = "https://api-chess.endermite.cn"
const WS_BASE_URL = "https://api-chess.endermite.cn"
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

**v2.1.0 前端重构重点（仅前端改动）**:
- 页面结构重组：`header` / `control-panel` / `status-panel` / `game-stage` 分区，提升信息层次
- 设计系统升级：统一 CSS 变量（颜色、间距、阴影、圆角、字体、动画曲线）
- 动效增强：卡片入场、按钮过渡、状态脉冲、Toast/弹窗转场
- 交互增强：新增房间号复制按钮，邀请弹窗改为统一组件风格
- 棋盘反馈增强：维护 `lastMove` 并绘制最近一步高亮标记
- 主题优化：亮暗主题均使用同一套语义变量，保证一致的组件表现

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

### 当前联调方式（推荐，仅运行前端）

后端已部署在 `https://api-chess.endermite.cn`，并由 `frontend/server.js` 通过 `/config.js` 注入前端。
本地只需启动前端：

```bash
cd frontend
npm install
node server.js
# 输出: 前端服务: http://localhost:5467
```

**访问**: http://localhost:5467

### 全量本地开发（可选）

如需本地自建后端用于调试，可额外启动 `backend/server.js`，并将 `frontend/server.js` 中接口地址改回本地。

### 生产环境部署

**1. 修改域名配置**

`frontend/server.js`:
```javascript
const API_BASE_URL = "https://api-chess.endermite.cn"
const WS_BASE_URL = "https://api-chess.endermite.cn"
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

### 4. 登录/注册按钮无效
- 检查浏览器控制台是否有JavaScript错误
- 确保 `initUserInterface()` 函数在 `game.js` 中被调用（v2.0.0+）
- 确认后端服务已启动（端口8647）
- 验证 `/config.js` 是否正常返回 `API_BASE_URL` 和 `WS_BASE_URL`

### 5. 游戏邀请收不到
- **原因1**: 社交WebSocket连接未建立。确保用户已登录，检查浏览器控制台是否有WebSocket连接错误。
- **原因2**: 被邀请方有多个WebSocket连接（游戏连接和社交连接），邀请可能发送到了未监听`game_invite`事件的socket。修复：后端v2.0.8+使用Socket.io房间机制，每个用户认证后自动加入以用户ID命名的房间，邀请通过房间发送，确保所有连接的socket都能收到。
- **原因3**: 邀请方社交WebSocket未正确发送邀请。确保`auth-manager.js`中的社交socket已连接并发送`invite_friend`事件。
- **解决方案**:
  1. 刷新页面重新登录，重建WebSocket连接。
  2. 检查浏览器控制台网络面板，查看WebSocket连接和事件流。
  3. 确保后端服务版本≥2.0.8，前端版本匹配。

---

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

## 用户系统

### 数据库设计

SQLite数据库包含以下表：
- `users`: 用户基本信息
- `friend_requests`: 好友请求记录
- `friendships`: 好友关系（双向）
- `games`: 游戏记录
- `user_stats`: 用户统计数据（总场次、胜率、ELO评分）

### 认证系统

**JWT令牌认证**：
- 注册：`POST /api/auth/register`
- 登录：`POST /api/auth/login`
- 获取当前用户：`GET /api/auth/me`
- 令牌有效期：7天

**WebSocket认证**：
连接后发送 `authenticate` 事件携带JWT令牌：
```javascript
socket.emit('authenticate', { token: 'JWT_TOKEN' })
```

### 好友系统

**API端点**：
- 搜索用户：`GET /api/users/search?q=关键词`
- 发送好友请求：`POST /api/friends/request`
- 处理好友请求：`POST /api/friends/respond`
- 获取好友列表：`GET /api/friends/list`
- 获取好友请求：`GET /api/friends/requests`

**在线状态**：
- 用户连接时自动标记为在线
- 好友会收到 `friend_status` 事件通知状态变化
- 断开连接后自动标记为离线

### 游戏邀请系统

**WebSocket事件**：

**客户端 → 服务器**：
- `invite_friend`: 邀请好友对战 `{ toUserId }`
- `respond_invite`: 响应邀请 `{ inviteId, fromUserId, accept }`

**服务器 → 客户端**：
- `game_invite`: 收到游戏邀请 `{ inviteId, fromUserId, fromUsername, fromSocketId, timestamp }`
- `invite_sent`: 邀请已发送确认 `{ inviteId, toUserId, toUsername, timestamp }`
- `invite_accepted`: 邀请被接受 `{ inviteId, roomId, color }`
- `invite_rejected`: 邀请被拒绝
- `friend_status`: 好友状态更新 `{ userId, online, status }`

**邀请流程**：
1. 玩家A邀请玩家B → `invite_friend`
2. 服务器检查B在线 → 发送 `game_invite` 给B
3. B接受邀请 → `respond_invite` 带 `accept: true`
4. 服务器创建房间 → 发送 `invite_accepted` 给双方
5. 双方自动加入房间开始游戏

### 战绩系统

**API端点**：
- 获取用户统计数据：`GET /api/stats`
- 获取游戏记录：`GET /api/games/history?limit=20`

**数据记录**：
- 每局游戏结束后自动保存记录
- 更新双方玩家统计数据（总场次、胜场、负场、平局、ELO评分）
- 支持AI模式、本地双人、联机对战记录

### 前端用户界面

**v2.1.0 界面结构**：
1. **Header 品牌区**：标题、副标题、用户状态、连接状态、主题切换集中展示
2. **Control Panel**：模式切换、人机难度、联机房间输入与复制、创建/加入入口
3. **Status Panel**：信息栏 + 模式/难度状态徽章，实时反映当前局面
4. **Game Stage**：棋盘主舞台 + 对局提示侧栏，布局更清晰
5. **Profile Modal**：好友、战绩、搜索三选项卡的统一卡片样式

**核心前端模块**：
- `auth-manager.js`: 用户认证管理
- `friends-manager.js`: 好友关系管理
- `stats-manager.js`: 战绩数据管理
- `profile-manager.js`: 个人主页UI管理
- `theme-manager.js`: 主题切换与持久化管理

**v2.1.0 交互增强**：
- Toast 提示组件统一化（`showMessage` 重构）
- 邀请弹窗组件化（统一视觉风格与遮罩层）
- 棋盘最近一步落子高亮（`lastMove`）
- 房间号一键复制（`copyRoomBtn`）
- 连接状态增强：实时 socket 状态 + 周期性 API 健康检测

### 部署说明

**新增依赖**：
```bash
cd backend
npm install sqlite3 bcrypt jsonwebtoken
```

**数据库初始化**：
首次启动后端服务时自动创建数据库表。

**配置说明**：
- JWT密钥：`backend/server.js` 中的 `JWT_SECRET`
- 生产环境需更换默认密钥
- 数据库文件：`backend/gomoku.db`

## 更新日志

### v2.1.0 (2026-04-21)
- **重构**：前端页面结构重组（Header / Control Panel / Status Panel / Game Stage）
- **重构**：主样式系统升级为设计令牌驱动（颜色、间距、圆角、阴影、动效）
- **新增**：动态氛围背景、卡片入场动画、统一主题过渡
- **新增**：房间号复制按钮（`copyRoomBtn`）
- **新增**：棋盘最近一步高亮标记（`lastMove`）
- **优化**：`showMessage` 改为统一 Toast 组件
- **优化**：邀请弹窗改为统一组件样式，避免内联样式碎片化
- **优化**：连接状态提示逻辑增强（socket 状态 + API 健康检测）
- **文档**：README / TECH_DOC 同步更新为“仅运行前端即可联调”的当前模式

### v2.0.1 (2026-04-14)
- **修复**：房间模块显示逻辑，现在只在联机对战模式下显示房间模块
- **修复**：房间模式下获胜后现在会正确更新登录用户的胜率统计数据
- **优化**：登录/注册UI，使用toast消息提示替代原生alert弹窗
- **改进**：增加游戏记录自动保存功能（PVP和AI模式）

### v2.0.2 (2026-04-14)
- **修复**：胜率不更新问题，确保房间系统下有人获胜时自动更新胜率、总局数等个人数据
- **修复**：房间系统下获胜后重新开始后点击棋盘没反应的问题，正确重置游戏状态
- **现代化**：好友系统UI，替换所有window.alert为现代化toast提示，优化按钮样式
- **美化**：统一按钮基础样式，添加自定义滚动条和输入框占位符样式，提升整体UI美观度
- **改进**：游戏结束后自动刷新用户统计数据（当个人主页打开时）

### v2.0.3 (2026-04-14)
- **修复**：好友在线状态显示问题，用户登录后自动建立社交WebSocket连接，实时更新好友在线状态
- **修复**：游戏邀请功能，添加WebSocket事件监听（friend_status、game_invite、invite_accepted等），实现好友间实时邀请对战
- **修复**：游戏记录保存问题，优化房间加入逻辑，确保已认证用户的游戏记录正确保存并更新胜率
- **新增**：社交WebSocket连接，用户登录后自动建立持久连接用于好友状态同步和游戏邀请
- **改进**：前端社交事件处理，统一处理游戏邀请接受/拒绝流程，自动加入房间

### v2.0.4 (2026-04-14)
- **修复**：好友邀请时WebSocket连接错误问题，现在正确使用社交WebSocket发送邀请
- **修复**：用户在线状态同步问题，新登录用户现在能立即看到已在线的好友
- **修复**：游戏邀请验证机制，添加邀请存储和验证逻辑，防止无效邀请
- **优化**：前端社交事件处理逻辑，避免重复事件处理
- **改进**：后端邀请管理，添加邀请状态跟踪和自动清理

### v2.0.5 (2026-04-14)
- **优化**：用户下拉菜单交互体验，解决鼠标悬停时下拉菜单消失问题，通过JavaScript控制显示/隐藏，添加300毫秒延迟关闭

### v2.0.6 (2026-04-14)
- **修复**：WebSocket多连接问题，将userSockets映射改为支持多个socket连接，避免因游戏连接断开导致用户状态错误更新
- **修复**：好友在线状态同步问题，确保后上线用户能正确获取先上线好友的在线状态
- **修复**：游戏邀请通知问题，改进邀请发送逻辑，确保邀请能正确送达被邀请方
- **优化**：前后端WebSocket事件处理，增加邀请相关事件的监听和处理

### v2.0.10 (2026-04-14)
- **修复**：自动登录后UI不更新问题，添加UI状态同步机制，确保页面加载时正确显示登录状态
- **改进**：前端auth-manager.js模块在初始化时自动触发UI更新，增强用户体验
- **优化**：updateUserUI函数添加重试机制，避免因脚本加载顺序导致的状态同步失败

### v2.0.9 (2026-04-14)
- **修复**：用户胜场统计错误问题，现在从对战记录中正确统计胜场数，而非仅计算当前会话
- **修复**：数据库user_stats表中wins/losses/draws字段更新逻辑，确保所有字段正确更新
- **修复**：AI模式下AI获胜时用户失败统计错误问题，现在正确记录为失败而非平局
- **改进**：updateUserStats函数健壮性，处理数据库NULL值并正确区分平局与AI获胜

### v2.0.8 (2026-04-14)
- **修复**：邀请对战功能中toUserId类型不匹配问题，确保userSockets映射正确查找
- **改进**：使用Socket.io房间机制发送邀请，每个用户认证后自动加入以用户ID命名的房间
- **改进**：邀请发送现在使用 `io.to(userId).emit()` 代替遍历socket集合，提高可靠性
- **修复**：响应邀请时也使用房间机制通知双方，避免因socket集合为空导致失败
- **优化**：添加更详细的调试日志，便于排查邀请问题

### v2.0.7 (2026-04-14)
- **修复**：邀请对战功能，邀请者发出请求但被邀请者收不到消息的问题
- **改进**：后端 `sendGameInvitation` 函数现在向用户的所有WebSocket连接发送邀请，确保至少一个连接能收到
- **改进**：邀请方现在使用发送邀请的socket ID作为 `fromSocketId`，提高准确性
- **优化**：前端游戏WebSocket不再重复监听 `game_invite` 事件，避免重复对话框
- **新增**：技术文档添加游戏邀请收不到的故障排除指南

## 版本信息

- **版本**: v2.1.0
- **日期**: 2026-04-21
- **架构**: Node.js + 仓颉混合架构 + 用户系统
- **仓颉引擎**: 已编译完成，位于 `backend/cangjie-engine/target/release/bin/main.exe`
- **新增功能**: 前端现代化重构、统一动效系统、棋盘最近一步高亮、房间号复制、统一 Toast 与邀请弹窗
- **当前运行方式**: 后端已部署于 `api-chess.endermite.cn`，本地仅需启动前端服务
