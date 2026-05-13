# TCP Congestion Lab

一个基于 Node.js + Express + Socket.IO 的课堂互动式 TCP 拥塞演示 demo。观众端发送很小的模拟请求，管理员端在大屏上把这些请求放大成可视化的数据包、队列、链路传输、延迟和丢包事件。当前版本先实现“模拟拥塞”效果，并保留后续接入 Reno、CUBIC、BBR、AIMD 等拥塞控制算法的扩展位置。

## 快速启动

```bash
npm install
npm start
```

服务只监听一个端口，默认是：

```text
http://localhost:13245
```

可通过环境变量覆盖端口：

```bash
PORT=13245 npm start
```

Windows PowerShell:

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

历史兼容入口：

```text
http://localhost:13245/admin.html
```

`/admin.html` 会 301 跳转到 `/admin/`。管理员页面文件位于 `public/admin/index.html`，因此可以直接访问 `/admin/`，不需要在 URL 中写 `.html`。

## 管理员登录

默认管理员口令：

```text

```

也可以通过环境变量覆盖：

```bash
ADMIN_CODE=your-code npm start
```

Windows PowerShell:

```powershell
$env:ADMIN_CODE="your-code"; npm start
```

注意：管理员口令不会在网页中提示。前端只提供密码输入框，实际校验在 `server.js` 的 Socket.IO `admin:login` 事件中完成。

## 技术栈

- Runtime: Node.js
- HTTP 服务: Express，负责静态资源托管、健康检查和兼容路由跳转。
- 实时通信: Socket.IO，负责观众端、管理员大屏和服务端模拟器之间的双向事件同步。
- 前端: 原生 HTML + CSS + JavaScript，无前端框架、无打包器，页面由 Express 直接托管。
- 可视化: DOM 动态同步、CSS variables、CSS keyframes、Web Animations API、Canvas sparkline。
- 拥塞控制: 内置课堂版 TCP Reno，包括 slow start、congestion avoidance、fast retransmit、fast recovery。
- 发送端建模: 观众端维护 sender buffer、sender cwnd、ssthresh、duplicate ACK 和 Reno 日志，模拟 TCP 发送端按拥塞窗口放包。
- 服务端建模: `src/congestionSimulator.js` 维护瓶颈队列、链路容量、传播延迟、丢包事件、ACK/送达事件和网络预设。
- 算法模块: `src/congestionAlgorithms.js` 提供 `demoDropTail` 与 `tcpReno`，后续可继续扩展 CUBIC、BBR、AIMD 等算法。
- 管理端大屏: 实时展示队列、in-flight 包、delivered 动画、packet loss、latency、cwnd、ssthresh、phase、duplicate ACK 和 Event Stream。
- 构建方式: 无构建步骤，修改后重启 `node server.js` 或 `npm start` 即可运行。
- 对外端口: 默认单端口 `13245`，可通过 `PORT` 环境变量覆盖。

依赖定义在 `package.json`：

- `express`: 托管静态页面、健康检查、兼容路由跳转。
- `socket.io`: 提供实时快照、单事件广播、管理员控制、Reno 演示事件广播。

## 目录结构

```text
.
├── package.json
├── package-lock.json
├── server.js
├── src
│   ├── congestionAlgorithms.js
│   └── congestionSimulator.js
└── public
    ├── index.html
    ├── audience.js
    ├── admin.js
    ├── styles.css
    └── admin
        └── index.html
```

核心职责：

- `server.js`: 应用入口，创建 Express/HTTP/Socket.IO 服务，监听端口，注册 Socket.IO 事件。
- `src/congestionSimulator.js`: 拥塞模拟核心，维护观众、请求、队列、传输中包、已送达包、丢包、事件流和网络预设。
- `src/congestionAlgorithms.js`: 拥塞控制算法占位模块，后续新增算法主要从这里开始。
- `public/index.html`: 观众端页面。
- `public/audience.js`: 观众端 Socket.IO 逻辑，包括单次发送和一键模拟多个设备。
- `public/admin/index.html`: 管理员登录与大屏页面。
- `public/admin.js`: 管理员端大屏渲染、事件流、队列同步、数据包动画、控制按钮逻辑。
- `public/styles.css`: 全站样式、浅色柔和主题和动效。

## 运行模型

项目当前是一个单进程、内存态模拟器：

1. 观众打开 `/` 后连接 Socket.IO。
2. 服务端为每个 socket 创建一个 viewer，并广播最新 `simulation:update` 快照。
3. 观众点击发送，或使用“一键模拟”批量发送多个虚拟设备请求。
4. 请求先进入 `inFlight`，短暂延迟后由当前算法决定进入队列还是丢弃。
5. 定时器 `processQueue()` 按链路容量从队列中取出数据包，经过模拟传播延迟后标记为 delivered。
6. 管理员端收到 `simulation:update` 和 `simulation:event`，实时渲染大屏指标、队列、事件流和数据包动画。

所有状态都在内存中，服务重启后会清空。当前 demo 不依赖数据库。

## Socket.IO 事件协议

### 服务端下发

`simulation:update`

发送完整模拟快照。观众端用它更新基本状态，管理员端用它更新大屏。

主要字段：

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
  algorithm,
  congestionWindow,
  inFlight,
  queued,
  delivered,
  dropped,
  events
}
```

`simulation:event`

发送单个事件，适合触发一次性动画或插入事件流。

常见 `type`：

- `req`: 新请求进入模拟器。
- `queued`: 请求进入瓶颈队列。
- `delivered`: 请求成功送达。
- `dropped`: 请求被丢弃。
- `reset`: 管理员重置模拟。
- `paused`: 管理员暂停。
- `resumed`: 管理员恢复。
- `preset`: 网络预设切换。
- `algorithm`: 算法切换。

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

观众端连接并发送 `audience:hello` 后，服务端返回当前 viewer 统计。

### 客户端上行

`audience:hello`

观众端连接后发送，可携带展示名。

```js
socket.emit("audience:hello", { name: "Alice" });
```

`request:send`

观众端发送一个模拟请求。请求实际很小，只用于驱动模拟状态和大屏动画。

```js
socket.emit("request:send", { size: 1, label: "device-1" }, ack);
```

服务端会限制：

- `label`: 最多 32 字符。
- `size`: 1 到 8，目前视觉层主要按小请求处理。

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

管理员端提交口令。通过后 socket 的 `role` 会被设置为 `admin`。

```js
socket.emit("admin:login", code, ack);
```

ack 示例：

```js
{
  ok: true,
  snapshot
}
```

`admin:control`

管理员控制模拟。只有登录成功的 admin socket 可以使用。

```js
socket.emit("admin:control", { type: "pause", value: true });
socket.emit("admin:control", { type: "reset" });
socket.emit("admin:control", { type: "preset", value: "crowded" });
socket.emit("admin:control", { type: "algorithm", value: "demoDropTail" });
```

## 模拟器状态

`src/congestionSimulator.js` 中的核心集合：

- `viewers`: `Map<socketId, viewer>`，保存观众统计。
- `queue`: 等待通过瓶颈链路的包。
- `inFlight`: 刚发送、尚未进入瓶颈队列判定的包。
- `delivered`: 最近成功送达的包。
- `dropped`: 最近丢弃的包。
- `events`: 管理员大屏事件流。

核心配置在 `state` 中：

- `queueCapacity`: 队列容量。
- `linkCapacity`: 链路处理能力，数值越大出队越快。
- `propagationDelay`: 模拟传播延迟。
- `baseLatency`: 基础延迟。
- `jitter`: 随机抖动。
- `algorithmId`: 当前算法 id。
- `congestionWindow`: 拥塞窗口展示值。
- `presetName`: 当前网络预设名。

网络预设在 `presets` 中：

- `calm`: 链路宽松，队列较难积压。
- `moderate`: 默认课堂演示状态。
- `crowded`: 拥挤场景，更容易出现排队和丢包。

## 当前拥塞演示逻辑

当前算法为 `demoDropTail`：

```js
decide({ queueLength, capacity }) {
  return queueLength < capacity ? "queue" : "drop";
}
```

也就是：

1. 队列未满时，新包进入队列。
2. 队列满时，新包直接丢弃。
3. `nextWindow()` 当前保持窗口不变，只作为后续算法展示占位。

这能稳定演示“请求突然变多 -> 队列变深 -> 延迟升高 -> 队列满后丢包”的过程。

## 后续算法扩展点

主要扩展文件：

```text
src/congestionAlgorithms.js
```

算法对象约定：

```js
const algorithms = {
  yourAlgorithmId: {
    id: "yourAlgorithmId",
    name: "Human Readable Name",
    description: "Shown on the admin screen.",
    decide({ queueLength, capacity, request, state }) {
      return "queue"; // or "drop"
    },
    nextWindow({ currentWindow, queueLength, lossRate }) {
      return currentWindow;
    }
  }
};
```

建议后续实现方式：

1. 在 `congestionAlgorithms.js` 中新增算法对象。
2. 让 `decide()` 根据队列长度、丢包率、窗口、RTT 或自定义状态决定 `queue/drop`。
3. 让 `nextWindow()` 返回新的拥塞窗口数值。
4. 如果算法需要持久化内部状态，可在 `congestionSimulator.js` 中给 `state` 增加算法状态对象，或让算法模块导出初始化函数。
5. 在 `public/admin/index.html` 中增加算法选择项。
6. 管理员端已经支持 `admin:control` 的 `algorithm` 类型，不需要改通信协议。

注意：当前 `getAlgorithm(id)` 会在 id 不存在时回退到 `demoDropTail`，所以新增算法时要确保管理员选择器里的 `value` 和算法对象的 `id` 一致。

## 观众端批量模拟

观众端支持两种输入：

- 单次发送：点击主按钮，模拟当前观众发送一个小请求。
- 一键模拟：填写设备数量，点击“一键模拟”，同一个真实浏览器 socket 会按短间隔发送多个带 `label: device-N` 的请求。

批量模拟上限在 `public/audience.js` 中由 `clampDeviceCount()` 控制：

```js
Math.max(1, Math.min(200, Number(value || 1)))
```

默认最大 200 个虚拟设备请求。发送间隔当前为 `index * 18ms`，避免浏览器在同一毫秒内塞入过多事件，同时仍能在大屏上形成明显拥塞。

## 管理员大屏渲染说明

管理员端重点文件：

```text
public/admin.js
```

关键渲染策略：

- 指标文本使用 `setText()` 做缓存，避免无意义 DOM 更新。
- 队列格子使用 `ensureQueueCells()` 和 `syncQueueGrid()` 复用 DOM。
- 传输中数据包使用 `syncPacketLane()` 按 `data-packet-id` 增量同步，避免每次快照清空重建导致动画抽动。
- 已送达数据包主要由 `simulation:event` 的 `delivered` 事件触发 `spawnDeliveredPacket()`，使用 Web Animations API 做一次性穿行动画。
- `deliveredAnimations` 用来避免同一个 delivered 事件重复生成动画。

曾经出现过的问题：如果管理员端每次收到快照都重建 `deliveredLane`，旧包会持续重置 CSS 动画，看起来像“抽动”。现在通过事件驱动的一次性动画和增量 DOM 同步规避这个问题。

服务端也会限制 delivered 快照窗口：

```js
delivered: delivered
  .filter((packet) => now - packet.finishedAt < 2600)
  .slice(-10)
  .map(publicPacket)
```

因此很久之前的请求不会继续留在大屏动画区域。

## 样式与视觉方向

当前视觉方向是浅色、柔和、现代的大屏互动风格，不走黑客风：

- 背景为浅色柔和渐变。
- 数据包、队列、指标卡使用明亮但不刺眼的 cyan/lime/coral/amber。
- 交互按钮有轻微动效。
- 管理员大屏更强调可视化冲击，观众端更强调一键操作。

样式集中在：

```text
public/styles.css
```

后续改 UI 时优先保持：

- 单端口静态托管。
- 无构建步骤。
- 管理员大屏适配投影或大屏。
- 观众端在手机上可直接操作。

## 健康检查

服务提供一个简单健康检查：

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

## 推荐验证流程

修改后建议至少执行：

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
http://localhost:13245/admin/
http://localhost:13245/
```

手动验证：

1. 管理员可以登录。
2. 观众单次发送能在大屏看到请求。
3. 观众一键模拟多个设备后，大屏队列、RPS、总请求数、延迟和事件流会变化。
4. delivered 动画只播放一次，不会长期抽动。
5. Pause、Reset、网络预设切换可用。

## 下一轮开发优先事项

如果下一次会话要继续实现真正的拥塞控制算法，建议从这里开始：

1. 先阅读 `src/congestionAlgorithms.js` 和本 README 的“后续算法扩展点”。
2. 决定要演示的算法，例如 AIMD、TCP Reno、CUBIC 或 BBR 的课堂简化版。
3. 定义管理员大屏需要展示的算法指标，例如 cwnd、ssthresh、RTT、loss event、bandwidth estimate。
4. 扩展 `state` 和 `snapshot()`，把算法指标下发给管理员端。
5. 在 `public/admin/index.html` 和 `public/admin.js` 中增加算法视图。
6. 保持观众端 API 不变，让演示仍然可以通过小请求和批量虚拟设备触发。
