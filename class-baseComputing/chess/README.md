# 五子棋在线对战系统

基于 **Node.js + 仓颉语言混合架构** 的全功能五子棋游戏，支持本地双人、人机对战、好友联机三种模式，并集成完整的用户社交系统。

---

## 特性

- **现代化前端重构（v2.1.0）**：全新玻璃拟态界面、动态环境背景、卡片化布局、状态徽章与细节动效（过渡/浮动/提示）
- **好友系统**：搜索用户、发送好友请求、实时在线状态同步、向好友发起对战邀请
- **战绩记录**：每局游戏自动保存，追踪胜/负/平场次及 ELO 评分变化，支持历史对局回顾
- **自动登录**：JWT 令牌持久化至 localStorage，7天免重新登录，刷新页面自动恢复登录状态
- **响应式设计**：三级断点（1024px / 767px / 480px）自适应布局，棋盘 Canvas 动态缩放，支持触屏操作（按钮最小高度44px）
- **亮/暗双主题**：跟随系统偏好或手动切换，主题偏好持久化
- **实时游戏邀请**：社交 WebSocket 与游戏 WebSocket 双连接架构，邀请通知即时送达并弹出确认对话框
- **服务器状态指示器**：右上角实时显示后端连接状态，每10秒心跳检测
- **视觉化反馈增强**：落子高亮、现代化 toast 消息、统一邀请弹窗、房间号一键复制
- **三档 AI 难度**：简单（贪心）/ 中等（攻防评分）/ 困难（必胜点检测+综合评估），由仓颉原生程序计算

---

## 关于本项目

本项目由 **AI Agent**（Claude Code Sonnet 4.6 + 部分 DeepSeek V3.2）完成绝大多数编码工作；**人工**担任项目经理与测试工程师角色——负责需求定义、功能验收，以及定位浏览器端难以通过日志直接发现的 UI 交互 bug（如下拉菜单消失、邀请收不到等）并描述给 Agent 修复。

---

## 技术栈

| 层次 | 技术 |
|---|---|
| 前端渲染 | 原生 HTML5 Canvas + 原生 JavaScript（ES6+）|
| 前端通信 | Socket.IO Client 4 |
| 前端样式 | 原生 CSS（设计令牌 + 玻璃拟态 + 响应式 + 动效系统）|
| 后端框架 | Node.js + Express 4 |
| 实时通信 | Socket.IO 4 |
| 数据库 | SQLite3（`sqlite` + `sqlite3` Promise 封装）|
| 认证 | JWT（jsonwebtoken，7天）+ bcrypt（cost=10）|
| AI 引擎 | 仓颉语言（Cangjie）编译的原生可执行文件 |

---

## 架构概览

```
混合架构：Node.js（+Socket.IO）后端 × 仓颉语言 AI 引擎

┌─────────────────────────────────────────────────────┐
│                    浏览器（前端）                     │
│                                                     │
│  index.html + game.js                               │
│  ├── auth-manager.js     用户认证 & 自动登录          │
│  ├── friends-manager.js  好友关系 API                │
│  ├── stats-manager.js    战绩数据                    │
│  ├── profile-manager.js  个人主页 UI                 │
│  └── theme-manager.js    亮/暗主题                   │
│                                                     │
│  双 WebSocket 连接：                                 │
│    ① 游戏 Socket  ─── 落子 / 房间事件               │
│    ② 社交 Socket  ─── 好友状态 / 游戏邀请            │
└──────────────┬──────────────────┬───────────────────┘
               │ HTTP REST API    │ Socket.IO
               ▼                  ▼
┌─────────────────────────────────────────────────────┐
│                   Node.js 后端                       │
│                                                     │
│  Express HTTP API（10个端点）                        │
│  Socket.IO 服务器                                    │
│  SQLite 数据库（5张表）                               │
│                                                     │
│  每次落子 spawn 子进程 ──▶ 仓颉引擎（main）             │
│                            ├── checkWin 胜负判断     │
│                            └── aiMove  AI落子        │
└─────────────────────────────────────────────────────┘
```

### 目录结构

```
chess/
├── TECH_DOC.md                   # 详细技术文档
├── backend/                      # 后端服务
│   ├── server.js                 # 主服务器（HTTP API + Socket.IO）
│   ├── database.js               # SQLite 数据库模块
│   ├── gomoku.db                 # SQLite 数据库文件
│   └── cangjie-engine/           # 仓颉 AI 引擎
│       ├── cjpm.toml             # 仓颉包管理配置
│       └── src/main.cj           # 仓颉源码（胜负判断 + AI 三难度）
└── frontend/                     # 前端服务
    ├── server.js                 # Express 静态服务器（动态注入接口地址）
    └── public/
        ├── index.html            # 单页应用主页面
        ├── game.js               # 核心游戏逻辑
        ├── styles/
        │   ├── main.css          # 主样式（设计令牌 + 组件 + 动效）
        │   ├── themes.css        # 深浅主题变量与过渡
        │   └── responsive.css    # 响应式布局（桌面/平板/移动端）
        └── js/modules/
            ├── auth-manager.js   # 用户认证 & 自动登录
            ├── friends-manager.js
            ├── stats-manager.js
            ├── profile-manager.js
            └── theme-manager.js
```

---

## 前端重构亮点（v2.1.0 / 2026-04-21）

- 全新首页结构：品牌区、控制区、状态区、棋盘舞台区分层，信息密度更清晰
- 重构视觉体系：引入统一设计变量（颜色、间距、圆角、阴影、字体、动效曲线）
- 深浅主题同步升级：亮暗主题保持一致语义与层级，不仅换色，整体对比与可读性同步优化
- 交互体验升级：模式切换、按钮悬停、弹窗出现、消息提示均采用统一动效节奏
- 棋盘反馈增强：最近一步落子高亮标记，强化对局可读性
- 社交交互优化：邀请弹窗改为统一样式，消息提示统一为 Toast 组件
- 联机易用性优化：新增“房间号复制”按钮，减少手动操作

## 运行方式（当前环境）

后端服务已部署在 `https://api-chess.endermite.cn`，并已写入 `frontend/server.js`，本地开发只需运行前端：

```bash
cd frontend
npm install
npm start
```

默认访问：`http://localhost:5467`

---

## API 端点

### 用户认证

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/register` | 用户注册 |
| POST | `/api/auth/login` | 用户登录，返回 JWT |
| GET | `/api/auth/me` | 获取当前用户信息 |

### 游戏

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/room/create` | 创建游戏房间（pvp 或 ai 模式）|
| GET | `/api/games/history` | 获取游戏历史记录 |
| GET | `/api/stats` | 获取用户统计数据（总场次、胜率、ELO）|

### 好友

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/users/search?q=关键词` | 搜索用户 |
| POST | `/api/friends/request` | 发送好友请求 |
| POST | `/api/friends/respond` | 处理好友请求（接受/拒绝）|
| GET | `/api/friends/list` | 获取好友列表（含在线状态）|
| GET | `/api/friends/requests` | 获取待处理好友请求 |

---

## Socket.IO 事件

### 客户端 → 服务器

| 事件 | 参数 | 说明 |
|---|---|---|
| `authenticate` | `{ token }` | JWT 认证，认证后自动加入以 userId 命名的房间 |
| `join` | `{ room, color }` | 加入游戏房间 |
| `move` | `{ row, col }` | 落子（0–14）|
| `restart` | — | 重置棋盘 |
| `invite_friend` | `{ toUserId }` | 向好友发送游戏邀请 |
| `respond_invite` | `{ inviteId, fromUserId, accept }` | 接受或拒绝邀请 |

### 服务器 → 客户端

| 事件 | 说明 |
|---|---|
| `authenticated` / `auth_error` | 认证结果 |
| `waiting` | 等待第二名玩家（PVP 模式）|
| `start` | 游戏开始，附初始棋盘和先手方 |
| `state` | 棋盘状态更新（含 `gameOver`、`winner`）|
| `opponentLeft` | 对手断开连接 |
| `friend_status` | 好友在线状态变化 |
| `game_invite` | 收到游戏邀请，弹出确认对话框 |
| `invite_sent` | 邀请发送确认 |
| `invite_accepted` / `invite_rejected` | 邀请响应结果 |

---

## 数据库设计

SQLite 数据库（`backend/gomoku.db`），共5张表：

| 表名 | 主要字段 | 说明 |
|---|---|---|
| `users` | id, username, password_hash, email, last_login | 用户基本信息 |
| `friend_requests` | from_user_id, to_user_id, status | 好友请求（pending/accepted/rejected）|
| `friendships` | user_id, friend_id | 双向好友关系 |
| `games` | player1_id, player2_id, winner_id, board_state, game_mode | 游戏记录（棋盘以 JSON 存储）|
| `user_stats` | user_id, total_games, wins, losses, draws, rating | ELO 评分及场次统计 |

在线状态存储在内存 Map 中，不持久化；5分钟无活动自动标记为 `away`。

---

## 仓颉 AI 引擎

仓颉语言（华为）编写，编译为独立可执行文件，通过 `spawn` 子进程调用，接收命令行 JSON 参数，输出 JSON 结果。

**两个接口：**

```bash
# 胜负判断
./main.exe checkWin '{"board":[...],"row":7,"col":7,"player":1}'
# 返回: {"win": true}

# AI 落子
./main.exe aiMove '{"board":[...],"difficulty":3}'
# 返回: {"row": 7, "col": 7}
```

**AI 难度：**

- **简单**：优先中心，找邻近空位（贪心）
- **中等**：全盘评分，取 `攻击分 + 防守分×2` 最大值
- **困难**：必胜点优先检测 → 阻断对手必胜点 → `攻击分×3 + 防守分×2` 综合评估

---

## 版本信息

- **当前版本**：v2.1.0
- **最后更新**：2026-04-21
- **详细技术文档**：见 [TECH_DOC.md](./TECH_DOC.md)
