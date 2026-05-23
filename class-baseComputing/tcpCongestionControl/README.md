# TCP Congestion Lab

一个用于课堂演示 TCP 拥塞控制的互动式 Web demo。观众端可以发送单个模拟请求，也可以一键模拟多个设备；管理员端大屏会把这些请求放大成可视化的数据包、瓶颈队列、传输动画、延迟、丢包和 Reno 状态变化。

当前版本重点演示：

- 瓶颈队列如何积压、出队和丢包
- 主动队列管理 AQM/RED 如何在队列满之前按概率 ECN 标记
- TCP Reno 的 slow start、congestion avoidance、fast retransmit、fast recovery
- 观众端 sender buffer 如何受 `cwnd` 限制
- 弱带宽服务器下的 Socket.IO 降流量传输策略

## 快速启动

```bash
npm install
npm start
```

默认监听端口：

```text
http://localhost:13245
```

可以通过环境变量覆盖端口：

```bash
PORT=13245 npm start
```

Windows PowerShell：

```powershell
$env:PORT=13245; npm start
```

## 页面入口

观众端：

```text
http://localhost:13245/
```

管理员大屏：

```text
http://localhost:13245/admin/
```

兼容入口：

```text
http://localhost:13245/admin.html
```

`/admin.html` 会 301 跳转到 `/admin/`。

## 管理员登录

默认管理员口令：

```text
[CONFIDENTIAL]
```

可以通过环境变量覆盖：

```bash
ADMIN_CODE=your-code npm start
```

Windows PowerShell：

```powershell
$env:ADMIN_CODE="your-code"; npm start
```

管理员口令不会在网页中提示。前端只提供密码输入框，实际校验在 `server.js` 的 Socket.IO `admin:login` 事件中完成。

## 完整技术栈

### Runtime 与服务端

- Runtime：Node.js
- HTTP 服务：Express
- HTTP Server：Node.js `http` 模块
- 实时通信：Socket.IO 4.x
- 静态资源托管：Express static middleware
- 健康检查：`GET /health`
- 路由兼容：`/admin.html` 跳转到 `/admin/`
- 状态存储：单进程内存状态，无数据库
- 进程模型：单 Node.js 进程，重启后模拟状态清空

### 前端

- 页面结构：原生 HTML
- 交互逻辑：原生 JavaScript
- 样式：原生 CSS
- 构建方式：无打包器、无前端框架、无构建步骤
- 动画：
  - CSS keyframes
  - Web Animations API
  - DOM 增量同步
- 图表：
  - Canvas sparkline
- 图标/图形：
  - 页面内联 SVG
  - CSS 绘制的数据包、队列、轨道和传输动画

### 实时通信与带宽优化

项目使用 Socket.IO，但为了适配低带宽服务器，当前版本做了通信分流：

- Socket.IO 只使用 WebSocket transport，避免 polling 额外开销
- 服务端开启 WebSocket 压缩：`perMessageDeflate`
- 管理员端加入 `admin` room
- 观众端加入 `audience` room
- 管理员端接收完整模拟快照，用于大屏可视化
- 观众端只接收极简快照，用于更新基础状态和 sender pacing
- `simulation:event` 不再广播给所有人：
  - 管理员端接收所有事件
  - 观众端只接收和自己有关的 delivered/dropped/ECN 标记事件，以及全局 reset
- 使用 `volatile.emit` 发送周期性快照，弱网下允许丢弃旧 UI 帧，避免消息堆积

相关环境变量：

```bash
ADMIN_UPDATE_INTERVAL=300
AUDIENCE_UPDATE_INTERVAL=800
```

含义：

- `ADMIN_UPDATE_INTERVAL`：管理员完整快照最小发送间隔，默认 `300ms`
- `AUDIENCE_UPDATE_INTERVAL`：观众端极简快照最小发送间隔，默认 `800ms`

管理员端还可以在 `Bandwidth Mode` 中运行时切换：

- `Low Bandwidth`：提高广播间隔，减少快照中的事件、in-flight、delivered 和 dropped 数据量。
- `Smooth`：默认模式，保留课堂演示的流畅度和适中数据量。
- `High Precision`：提高刷新密度并保留更多历史事件，适合本地或稳定网络。

弱带宽服务器建议：

```bash
ADMIN_UPDATE_INTERVAL=500 AUDIENCE_UPDATE_INTERVAL=1500 npm start
```

如果服务器只有几 Mbps 带宽，可以继续增大：

```bash
ADMIN_UPDATE_INTERVAL=800 AUDIENCE_UPDATE_INTERVAL=2000 npm start
```

### 拥塞控制与网络模拟

服务端模拟器位于：

```text
src/congestionSimulator.js
```

它维护：

- `viewers`：观众连接和统计信息
- `queue`：瓶颈队列
- `inFlight`：刚进入网络、尚未判定进入队列的数据包
- `delivered`：最近送达的数据包
- `dropped`：最近丢弃的数据包
- `events`：管理员大屏事件流
- `state`：网络预设、队列容量、链路容量、延迟、课堂脚本状态等

算法模块位于：

```text
src/congestionAlgorithms.js
```

当前课堂演示默认使用 `tcpReno`。`demoDropTail` 仍保留在内部算法模块中，作为基础队列判定的 fallback，不再暴露为管理员端选择项。

`tcpReno` 维护：

- `cwnd`
- `ssthresh`
- `phase`
- `duplicateAckCount`
- `duplicateAckFor`
- `pendingLoss`
- `retransmissions`

### 观众端 sender 建模

观众端逻辑位于：

```text
public/audience.js
```

观众端不是直接把一键模拟的所有设备请求一次性打到服务端，而是先进入 sender buffer，再按 sender `cwnd` 放行。

观众端维护：

- `senderBuffer`：应用层待发送请求队列
- `clientInFlight`：当前观众端已经发出但尚未收到 delivered/dropped 的请求数
- `senderControl.cwnd`：发送端拥塞窗口
- `senderControl.ssthresh`：慢启动阈值
- `senderControl.phase`：`slow-start`、`congestion-avoidance`、`fast-recovery`
- `senderControl.duplicateAckCount`：重复 ACK 计数
- `renoLog`：观众端 Reno 状态日志

发送规则：

```text
可发送数量 = floor(cwnd) - clientInFlight
```

只有存在窗口空位时，sender buffer 中的请求才会进入网络。

### Reno 实现

当前 Reno 采用课堂演示版实现，核心规则如下。

慢启动：

```text
初始 cwnd = 1 MSS
每收到一个新的 ACK，cwnd += 1 MSS
按 RTT 观察时近似指数增长：1 -> 2 -> 4 -> 8 -> 16 ...
当 cwnd >= ssthresh，进入 congestion avoidance
```

拥塞避免：

```text
每收到一个新的 ACK，cwnd += 1 / cwnd
按 RTT 观察时约每轮增长 1 MSS
```

loss 信号：

```text
ssthresh = floor(cwnd / 2)
cwnd = ssthresh
phase = congestion-avoidance
```

快速重传演示：

```text
模拟 M3 丢失
接收端重复 ACK M2
第 3 个重复 ACK 后触发 fast retransmit
ssthresh = floor(cwnd / 2)
cwnd = ssthresh + 3
phase = fast-recovery
```

快速恢复：

```text
fast-recovery 中继续收到重复 ACK，cwnd += 1
收到新的 ACK 后，cwnd = ssthresh
phase = congestion-avoidance
```

为了课堂稳定演示，观众端提供一个按钮：

```text
模拟丢包 / 快速重传
```

点击后会同时：

- 在观众端 Reno 日志中显示 duplicate ACK、fast retransmit、fast recovery
- 通过 Socket.IO 通知服务端
- 在管理员大屏 Event Stream 中显示 `loss`、`dup-ack`、`fast-retransmit`、`fast-recovery`

## 目录结构

```text
.
├── package.json
├── package-lock.json
├── server.js
├── README.md
├── src
│   ├── congestionAlgorithms.js
│   └── congestionSimulator.js
└── public
    ├── index.html
    ├── audience.js
    ├── admin.js
    ├── shared
    │   └── ui.js
    ├── styles.css
    └── admin
        └── index.html
```

核心职责：

- `server.js`：应用入口，创建 Express、HTTP Server 和 Socket.IO，处理登录、控制、事件分流、快照节流。
- `src/congestionSimulator.js`：模拟器核心，维护队列、数据包、事件、预设和全局算法状态。
- `src/congestionAlgorithms.js`：拥塞控制算法模块，当前包含 DropTail 和 TCP Reno。
- `public/index.html`：观众端页面。
- `public/audience.js`：观众端发送逻辑、sender buffer、Reno 状态机、快速重传演示按钮。
- `public/admin/index.html`：管理员登录与大屏页面。
- `public/admin.js`：管理员大屏渲染、队列动画、Event Stream、算法指标展示。
- `public/shared/ui.js`：前端公共工具，包括 Socket.IO WebSocket 创建、DOM 查询、文本缓存更新、时长和窗口格式化。
- `public/styles.css`：全站样式、布局、动画和响应式适配。

## 运行模型

1. 观众打开 `/`，通过 WebSocket 连接 Socket.IO。
2. 服务端把该 socket 加入 `audience` room，并注册 viewer。
3. 管理员打开 `/admin/`，输入口令后加入 `admin` room，并从 viewer 列表移除。
4. 观众点击发送或一键模拟，多个虚拟设备请求先进入浏览器本地 sender buffer。
5. 观众端按 `cwnd` 和 `clientInFlight` 计算窗口空位，有空位才调用 `request:send`。
6. 服务端接收请求后，先进入 `inFlight`，短暂延迟后决定进入瓶颈队列或丢包。
7. `processQueue()` 按链路容量从队列取出数据包，经过模拟传播延迟后标记 delivered。
8. delivered/dropped 事件回到对应观众端，驱动 sender `cwnd` 更新。
9. 管理员端接收完整快照和所有事件，渲染大屏。

## Socket.IO 事件

### 服务端下发

`simulation:update`

管理员端收到完整快照，观众端收到极简快照。

管理员完整快照包含：

```js
{
  startedAt,
  paused,
  presetName,
  activeViewers,
  totalRequests,
  requestsPerSecond,
  queueDepth,
  queueCapacity,
  latency,
  packetLoss,
  linkCapacity,
  propagationDelay,
  bandwidthMode,
  bandwidthProfile,
  algorithm,
  algorithmState,
  ssthresh,
  congestionPhase,
  duplicateAckCount,
  congestionWindow,
  inFlight,
  ackFlight,
  queued,
  delivered,
  dropped,
  events
}
```

观众极简快照包含：

```js
{
  startedAt,
  paused,
  activeViewers,
  queueDepth,
  queueCapacity,
  linkCapacity,
  propagationDelay
}
```

`simulation:event`

单个事件。常见类型：

- `req`
- `queued`
- `delivered`
- `dropped`
- `aqm`
- `aqm-mark`
- `ecn`
- `loss`
- `dup-ack`
- `ack`
- `fast-retransmit`
- `fast-recovery`
- `retransmit`
- `reset`
- `paused`
- `resumed`
- `preset`
- `algorithm`
- `bandwidth`
- `lesson`

事件结构：

```js
{
  id,
  type,
  message,
  requestId,
  shortId,
  viewerId,
  viewerName,
  latency,
  time
}
```

`viewer:ready`

观众端发送 `audience:hello` 后，服务端返回该 viewer 当前统计。

### 客户端上行

`audience:hello`

```js
socket.emit("audience:hello", { name: "Alice" });
```

`request:send`

```js
socket.emit("request:send", { size: 1, label: "device-1" }, ack);
```

ack 示例：

```js
{
  ok: true,
  status: "accepted",
  requestId: 4801,
  viewer
}
```

`admin:login`

```js
socket.emit("admin:login", code, ack);
```

`admin:control`

```js
socket.emit("admin:control", { type: "pause", value: true });
socket.emit("admin:control", { type: "reset" });
socket.emit("admin:control", { type: "preset", value: "crowded" });
socket.emit("admin:control", { type: "bandwidth", value: "low" });
socket.emit("admin:control", { type: "aqm", value: true });
socket.emit("admin:control", { type: "walkthrough" });
```

`reno:demo`

观众端快速重传演示按钮使用：

```js
socket.emit("reno:demo", { type: "fast-retransmit" });
```

## 管理端功能

管理员大屏包含：

- 活跃观众数
- 队列深度
- 平均延迟
- 丢包率
- 请求速率
- 总请求数
- 网络预设选择
- 带宽模式选择：`Low Bandwidth` / `Smooth` / `High Precision`
- AQM/RED 开关：默认关闭，开启后 RED 使用 ECN 标记而不是早期丢包
- 课堂脚本：手动单步推进 Reno walkthrough，并驱动中间演示区的数据包进入 in-flight、queue、delivered、ACK 返回和 retransmit 动画
- in-flight 数据包动画
- 瓶颈队列网格
- delivered 动画
- Event Stream
- TCP Reno 算法状态：
  - `cwnd`
  - `ssthresh`
  - `phase`
  - `dup ACK`
- AQM/RED 状态：
  - `avg_len`
  - `min_th`
  - `max_th`
  - `max_p`
  - `Pb`
  - `Pa`
  - `count`
  - marks/forced marks/forced drops

RED 使用课堂演示版实时队列长度作为 `avg_len`，按截图中的公式计算基础概率 `Pb` 和最终概率 `Pa`。当队列长度小于 `min_th` 时直接入队；大于等于 `max_th` 且队列仍有空间时强制 ECN 标记；位于两个阈值之间时按 `Pa` 随机 ECN 标记。被标记的数据包仍会入队并送达，ACK 返回时携带 ECN Echo，发送端降低 `cwnd` 但不把它计为丢包，也不需要重传。只有队列真的满了才会实际 drop。

为了避免被标记的数据包长时间排队后才把拥塞信号带回发送端，当前实现单独维护 `ecn:signal` 控制通道。RED 决定标记第一个包时会立即向对应观众端发送 ECN 控制信号，发送端在这一轮拥塞中只降低一次窗口；后续仍在队列中的 ECN 标记包只用于可视化和统计，不会反复触发降速。队列长度回落到 `min_th` 以下后，下一次 RED 标记才会开启新的 ECN 轮次。

Event Stream 是可滚动列表，最新事件位于最上方。管理员端维护本地事件缓冲，避免实时事件被稍旧的快照覆盖后“闪一下又消失”。

## 网络预设

预设定义在 `src/congestionSimulator.js`：

- `calm`：链路宽松，队列较难积压。
- `moderate`：默认课堂演示状态。
- `crowded`：拥挤场景，更容易出现排队和丢包。

## 弱带宽部署建议

如果服务器上行带宽很小，例如 3Mbps：

1. 确认反向代理支持 WebSocket upgrade。
2. 不要让 Nginx/网关回退成 HTTP polling。
3. 提高快照间隔：

```bash
ADMIN_UPDATE_INTERVAL=800 AUDIENCE_UPDATE_INTERVAL=2000 npm start
```

4. 如果观众很多，可以降低单次模拟设备数量，例如从 30 降到 10-20。
5. 管理员大屏建议只开一个页面，避免多个 admin 同时接收完整快照。

Nginx 反代需要包含类似配置：

```nginx
location /socket.io/ {
    proxy_pass http://127.0.0.1:13245;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
```

## 健康检查

```text
GET /health
```

返回示例：

```json
{
  "ok": true,
  "port": 13245,
  "running": true
}
```

## 验证流程

修改后建议执行：

```bash
node --check server.js
node --check src/congestionSimulator.js
node --check src/congestionAlgorithms.js
node --check public/audience.js
node --check public/admin.js
npm start
```

然后打开：

```text
http://localhost:13245/
http://localhost:13245/admin/
```

手动验证：

1. 管理员可以登录。
2. 观众单次发送能在大屏看到请求进入网络。
3. 一键模拟后，观众端 sender buffer 会先增加，然后按 `cwnd` 逐步发送。
4. 慢启动日志能看到 RTT 轮次近似指数增长。
5. 队列积压时大屏 Queue Depth 会变化。
6. delivered 动画不会重复抽动。
7. Event Stream 最新事件在最上方，并且可以滚动查看历史。
8. 点击“模拟丢包 / 快速重传”后，观众端和管理员端都能看到 duplicate ACK、fast retransmit、fast recovery。
9. 管理员端点击 `Start Walkthrough` 后，按钮变为 `Next Step`，每点一次推进一个课堂步骤，中间演示区应出现 M1、M2、M3、M3 RTX 等模拟数据包运动、入队变化，以及粉色 ACK 回程包。

## 后续扩展方向

- 为每个观众端维护服务端侧独立 Reno 流，而不是当前的课堂简化混合模型。
- 增加 CUBIC、BBR、AIMD 等算法。
- 增加真实 RTT 估计、RTO 估计和超时重传演示。
- 增加管理员端带宽模式，例如“低带宽 / 流畅 / 高精度”。
- 增加服务端压力保护，例如全局请求速率上限和每 socket burst 上限。
