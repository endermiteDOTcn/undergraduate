# 协同算法演示画板（Auto Sync Drawboard）

这是一个可直接用于课堂/路演的协同系统演示项目，核心目标是：

- 保留多人实时协同画板
- 把协同系统关键知识点做成可交互演示（WebRTC 除外）
- 提供管理员登录，保证只有管理员可以触发演示动作

## 1. 对应博客内容的实现映射

### 1.1 网络通信技术

本项目实现了三种可切换的通信演示模式（同一份共享计数器）：

1. **REST 轮询（Polling）**
- 客户端每隔固定时间请求 `/api/transport/events?since=...`
- 特点：简单、请求数高、存在空转请求

2. **REST Long Poll**
- 客户端请求 `/api/transport/long-poll?since=...`
- 服务端有新事件才返回，否则超时返回
- 特点：比轮询省请求，但服务端要维护挂起连接

3. **WebSocket**
- 双向长连接（Socket.IO）
- 服务端事件直接推送 `transport:event`
- 特点：实时性最好、推送自然

演示面板内可看到：`Counter / Revision / 请求数 / 累计字节 / 最近延迟`。

### 1.2 同步策略

实现了两种策略并行对比：

1. **State-based**
- 管理员推送完整文档到 `/api/sync/state`
- 显示每次 payload 大小

2. **Operation-based**
- 仅发送操作（insert/delete）到 `/api/sync/op`
- 服务端维护操作日志并广播
- 同样显示 payload 大小

你可以现场对比两者在传输成本和语义表达上的差异。

### 1.3 冲突解决

实现了三组演示：

1. **Lock（互斥锁）**
- 管理员开关锁：`/api/conflict/lock/enable`
- 客户端可申请/释放锁（Socket）
- 锁被持有时，其他客户端画板写入会被拒绝

2. **CRDT（Operation-based）**
- **Counter Add**：展示可交换操作（commutative）
- **Sequence with ID**：节点按唯一 ID 决定确定性顺序，演示“用 ID 规则化并发插入”

3. **OT（Operation Transform）**
- 使用并发插入模拟接口 `/api/conflict/ot/simulate`
- 服务端按到达顺序先应用一条，再对另一条做 transform
- 返回 `firstApplied / transformedSecond / finalText`

### 1.4 其他协同外围能力

- **Presence 系统**：在线成员列表、昵称同步
- **权限与鉴权**：管理员登录（HTTP Only Session Cookie）
- **日志与可观测性**：前端事件流日志面板
- **实时画板能力**：多人同步笔迹、画板清空（管理员）

## 2. 管理员与权限

### 默认管理员账号

- 用户名：`endermite`
- 密码：`drawboard-demo`

> 建议正式演示前使用环境变量覆盖默认值。

### 环境变量

- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`
- `PORT`（默认 `4268`）

示例（PowerShell）：

```powershell
$env:ADMIN_USERNAME='your-name'
$env:ADMIN_PASSWORD='your-strong-password'
npm start
```

## 3. 快速启动

```bash
npm install
npm start
```

打开：`http://localhost:4268`

`npm run dev` 可使用 Node `--watch` 模式。

## 4. 建议的现场演示顺序

1. 打开页面，先展示多人同时画图（协同基本能力）
2. 切到“网络通信层”，依次切换 `Polling -> Long Poll -> WebSocket`
3. 切到“同步策略”，对比 State-based 与 Operation-based 的 payload
4. 切到“冲突解决”，演示 Lock、CRDT、OT
5. 最后展示 Presence 与事件日志，总结系统工程面能力

## 5. 目录结构

```text
.
├── index.js              # Express + Socket.IO 服务端（API + 实时事件）
├── index.html            # 主界面结构
├── public
│   ├── css/main.css      # 全新演示视觉样式
│   └── js/main.js        # 前端交互逻辑（画板 + 演示面板 + 登录）
└── README.md
```

## 6. 说明

- 本项目按你的要求，**不包含 WebRTC 数据通道协同实现**。
- 当前数据为内存态，服务重启后演示数据会清空（适合课堂演示）。
