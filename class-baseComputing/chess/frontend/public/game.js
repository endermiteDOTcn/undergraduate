// ==================== 全局状态 ====================
const BOARD_SIZE = 15
let CELL_SIZE = 40 // 改为变量，动态计算
const EMPTY = 0
const BLACK = 1
const WHITE = 2

let gameMode = 'local'  // 'local' | 'ai' | 'online'
let aiDifficulty = 1
let currentPlayer = BLACK
let board = []
let gameOver = false
let myColor = null  // 联机模式下我的颜色
let roomId = null
let socket = null

// ==================== 用户界面初始化 ====================
function initUserInterface() {
    // 更新用户界面状态
    updateUserUI()

    // 登录按钮事件
    document.getElementById('loginBtn')?.addEventListener('click', () => {
        showLoginModal()
    })

    // 注册按钮事件
    document.getElementById('registerBtn')?.addEventListener('click', () => {
        showRegisterModal()
    })

    // 个人主页按钮
    document.getElementById('profileLink')?.addEventListener('click', (e) => {
        e.preventDefault()
        window.profileManager.show()
    })

    // 好友列表按钮
    document.getElementById('friendsLink')?.addEventListener('click', (e) => {
        e.preventDefault()
        window.profileManager.show()
        // 切换到好友选项卡
        setTimeout(() => window.profileManager.switchTab('friends'), 100)
    })

    // 战绩按钮
    document.getElementById('statsLink')?.addEventListener('click', (e) => {
        e.preventDefault()
        window.profileManager.show()
        // 切换到游戏记录选项卡
        setTimeout(() => window.profileManager.switchTab('games'), 100)
    })

    // 退出登录按钮
    document.getElementById('logoutLink')?.addEventListener('click', (e) => {
        e.preventDefault()
        if (confirm('确定要退出登录吗？')) {
            window.authManager.logout()
        }
    })

    // 登录表单提交
    document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
        e.preventDefault()
        await handleLogin()
    })

    // 注册表单提交
    document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
        e.preventDefault()
        await handleRegister()
    })

    // 取消登录按钮
    document.getElementById('cancelLogin')?.addEventListener('click', () => {
        hideLoginModal()
    })

    // 取消注册按钮
    document.getElementById('cancelRegister')?.addEventListener('click', () => {
        hideRegisterModal()
    })

    // 关闭个人主页
    document.getElementById('closeProfile')?.addEventListener('click', () => {
        window.profileManager.hide()
    })

    // 用户下拉菜单交互优化（解决悬停消失问题）
    const userMenu = document.querySelector('.user-menu')
    const userDropdown = document.getElementById('userDropdown')
    let dropdownTimer = null

    if (userMenu && userDropdown) {
        userMenu.addEventListener('mouseenter', () => {
            if (dropdownTimer) {
                clearTimeout(dropdownTimer)
                dropdownTimer = null
            }
            userDropdown.classList.add('show')
        })

        userMenu.addEventListener('mouseleave', () => {
            dropdownTimer = setTimeout(() => {
                userDropdown.classList.remove('show')
                dropdownTimer = null
            }, 300) // 300毫秒延迟，让用户有时间移动到下拉菜单
        })
    }
}

// 更新用户界面显示
function updateUserUI() {
    const userStatus = document.getElementById('userStatus')
    const userLoggedIn = document.getElementById('userLoggedIn')
    const usernameSpan = document.getElementById('username')

    // 如果authManager尚未加载，延迟重试（最多重试10次）
    if (typeof window.authManager === 'undefined') {
        updateUserUI.retryCount = (updateUserUI.retryCount || 0) + 1
        if (updateUserUI.retryCount > 10) {
            console.warn('authManager未加载，达到最大重试次数')
            return
        }
        console.log(`authManager未加载，延迟重试更新UI (${updateUserUI.retryCount}/10)`)
        setTimeout(updateUserUI, 100)
        return
    }
    // 重置重试计数器
    updateUserUI.retryCount = 0

    if (window.authManager.isAuthenticated) {
        userStatus.style.display = 'none'
        userLoggedIn.style.display = 'flex'
        usernameSpan.textContent = window.authManager.username
        console.log('UI更新为已登录状态:', window.authManager.username)
    } else {
        userStatus.style.display = 'flex'
        userLoggedIn.style.display = 'none'
        console.log('UI更新为未登录状态')
    }
}

// 显示登录模态框
function showLoginModal() {
    document.getElementById('loginModal').classList.add('active')
    document.getElementById('loginUsername').focus()
}

// 隐藏登录模态框
function hideLoginModal() {
    document.getElementById('loginModal').classList.remove('active')
    document.getElementById('loginForm').reset()
}

// 显示注册模态框
function showRegisterModal() {
    document.getElementById('registerModal').classList.add('active')
    document.getElementById('registerUsername').focus()
}

// 隐藏注册模态框
function hideRegisterModal() {
    document.getElementById('registerModal').classList.remove('active')
    document.getElementById('registerForm').reset()
}

// 处理登录
async function handleLogin() {
    const username = document.getElementById('loginUsername').value
    const password = document.getElementById('loginPassword').value

    if (!username || !password) {
        showMessage('请输入用户名和密码', 'error')
        return
    }

    const result = await window.authManager.login(username, password)
    if (result.success) {
        showMessage('登录成功！', 'success')
        updateUserUI()
        hideLoginModal()

        // WebSocket认证
        if (socket && socket.connected) {
            socket.emit('authenticate', { token: window.authManager.token })
        }
    } else {
        showMessage(`登录失败: ${result.error}`, 'error')
    }
}

// 处理注册
async function handleRegister() {
    const username = document.getElementById('registerUsername').value
    const email = document.getElementById('registerEmail').value
    const password = document.getElementById('registerPassword').value
    const confirmPassword = document.getElementById('registerConfirmPassword').value

    if (!username || !password) {
        showMessage('请输入用户名和密码', 'error')
        return
    }

    if (password !== confirmPassword) {
        showMessage('两次输入的密码不一致', 'error')
        return
    }

    const result = await window.authManager.register(username, password, email || null)
    if (result.success) {
        showMessage('注册成功！请登录', 'success')
        hideRegisterModal()
        showLoginModal()
        document.getElementById('loginUsername').value = username
        document.getElementById('loginPassword').value = password
    } else {
        showMessage(`注册失败: ${result.error}`, 'error')
    }
}

// ==================== DOM 元素 ====================
const canvas = document.getElementById('canvas')
const ctx = canvas.getContext('2d')
const infoBar = document.getElementById('infoBar')
const restartBtn = document.getElementById('restartBtn')
const difficultySelector = document.getElementById('difficultySelector')
const roomSection = document.getElementById('roomSection')
const roomInput = document.getElementById('roomInput')
const createRoomBtn = document.getElementById('createRoomBtn')
const joinRoomBtn = document.getElementById('joinRoomBtn')
const connectionStatus = document.getElementById('connectionStatus')

// ==================== 响应式Canvas ====================
function updateCanvasSize() {
    const container = canvas.parentElement
    if (!container) return

    // 计算可用空间
    const containerWidth = container.clientWidth
    const containerHeight = container.clientHeight
    const maxSize = Math.min(containerWidth, containerHeight) - 40 // 减去边距

    // 计算单元格大小
    let cellSize = Math.floor(maxSize / BOARD_SIZE)
    cellSize = Math.max(20, Math.min(cellSize, 50)) // 最小20px，最大50px

    // 更新全局变量
    CELL_SIZE = cellSize

    // 更新Canvas尺寸
    const canvasSize = cellSize * BOARD_SIZE + cellSize * 2 // 边距
    canvas.width = canvasSize
    canvas.height = canvasSize

    // 更新CSS尺寸
    canvas.style.width = `${canvasSize}px`
    canvas.style.height = `${canvasSize}px`

    // 重绘棋盘
    if (board && board.length > 0) {
        drawBoard()
    }
}

// 监听窗口大小变化
window.addEventListener('resize', updateCanvasSize)
// 监听主题变化（更新棋盘颜色）
document.addEventListener('themechange', updateCanvasSize)

// ==================== 初始化 ====================
function initBoard() {
    // 确保Canvas尺寸正确
    updateCanvasSize()

    board = []
    for (let i = 0; i < BOARD_SIZE; i++) {
        board[i] = []
        for (let j = 0; j < BOARD_SIZE; j++) {
            board[i][j] = EMPTY
        }
    }
    currentPlayer = BLACK
    gameOver = false
    drawBoard()
}

function drawBoard() {
    // 尝试从CSS变量获取棋盘颜色，失败则使用默认值
    let boardColor = '#dcb35c'
    try {
        const root = document.documentElement
        const cssColor = getComputedStyle(root).getPropertyValue('--board-color').trim()
        if (cssColor) {
            boardColor = cssColor
        }
    } catch (err) {
        console.warn('无法获取CSS变量 --board-color:', err)
    }

    ctx.fillStyle = boardColor
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.strokeStyle = '#000'
    ctx.lineWidth = 1
    for (let i = 0; i < BOARD_SIZE; i++) {
        ctx.beginPath()
        ctx.moveTo(CELL_SIZE, CELL_SIZE + i * CELL_SIZE)
        ctx.lineTo(CELL_SIZE + (BOARD_SIZE - 1) * CELL_SIZE, CELL_SIZE + i * CELL_SIZE)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(CELL_SIZE + i * CELL_SIZE, CELL_SIZE)
        ctx.lineTo(CELL_SIZE + i * CELL_SIZE, CELL_SIZE + (BOARD_SIZE - 1) * CELL_SIZE)
        ctx.stroke()
    }

    // 绘制棋子
    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j] !== EMPTY) {
                drawPiece(i, j, board[i][j])
            }
        }
    }
}

function drawPiece(row, col, color) {
    const x = CELL_SIZE + col * CELL_SIZE
    const y = CELL_SIZE + row * CELL_SIZE
    ctx.beginPath()
    ctx.arc(x, y, CELL_SIZE * 0.4, 0, Math.PI * 2)
    ctx.fillStyle = color === BLACK ? '#000' : '#fff'
    ctx.fill()
    ctx.strokeStyle = '#333'
    ctx.lineWidth = 2
    ctx.stroke()
}

function checkWin(row, col, player) {
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]
    for (let [dx, dy] of dirs) {
        let count = 1
        for (let i = 1; i <= 4; i++) {
            const r = row + dx * i, c = col + dy * i
            if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) break
            if (board[r][c] === player) count++
            else break
        }
        for (let i = 1; i <= 4; i++) {
            const r = row - dx * i, c = col - dy * i
            if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) break
            if (board[r][c] === player) count++
            else break
        }
        if (count >= 5) return true
    }
    return false
}

function makeMove(row, col) {
    if (gameOver || board[row][col] !== EMPTY) return false

    // 联机模式检查轮次
    if (gameMode === 'online' && myColor !== null) {
        if ((currentPlayer === BLACK && myColor !== 'black') ||
            (currentPlayer === WHITE && myColor !== 'white')) {
            return false
        }
    }

    board[row][col] = currentPlayer
    drawBoard()

    if (checkWin(row, col, currentPlayer)) {
        gameOver = true
        const winner = currentPlayer === BLACK ? '黑方' : '白方'
        infoBar.textContent = `${winner}获胜！`
        restartBtn.style.display = 'block'
        return true
    }

    // 检查平局
    let full = true
    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j] === EMPTY) {
                full = false
                break
            }
        }
        if (!full) break
    }
    if (full) {
        gameOver = true
        infoBar.textContent = '平局！'
        restartBtn.style.display = 'block'
        return true
    }

    currentPlayer = currentPlayer === BLACK ? WHITE : BLACK
    updateInfo()
    return true
}

function updateInfo() {
    if (gameOver) return

    if (gameMode === 'local') {
        infoBar.textContent = `当前：${currentPlayer === BLACK ? '黑方' : '白方'}落子`
    } else if (gameMode === 'ai') {
        infoBar.textContent = currentPlayer === BLACK ? '你的回合（黑方）' : 'AI思考中...'
    } else if (gameMode === 'online') {
        if (myColor === null) {
            infoBar.textContent = '等待连接...'
        } else {
            const isMyTurn = (currentPlayer === BLACK && myColor === 'black') ||
                             (currentPlayer === WHITE && myColor === 'white')
            infoBar.textContent = isMyTurn ? '你的回合' : '对方回合'
        }
    }
}

// 显示消息提示（替代alert）
function showMessage(message, type = 'info') {
    // 创建消息元素
    const messageEl = document.createElement('div')
    messageEl.className = `message-toast ${type}`
    messageEl.textContent = message
    messageEl.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 16px;
        border-radius: 4px;
        color: white;
        background-color: ${type === 'error' ? '#f44336' : type === 'success' ? '#4caf50' : '#2196f3'};
        box-shadow: 0 2px 5px rgba(0,0,0,0.2);
        z-index: 9999;
        opacity: 0;
        transform: translateX(100%);
        transition: opacity 0.3s, transform 0.3s;
    `

    document.body.appendChild(messageEl)

    // 触发动画
    setTimeout(() => {
        messageEl.style.opacity = '1'
        messageEl.style.transform = 'translateX(0)'
    }, 10)

    // 自动移除
    setTimeout(() => {
        messageEl.style.opacity = '0'
        messageEl.style.transform = 'translateX(100%)'
        setTimeout(() => {
            if (messageEl.parentNode) {
                document.body.removeChild(messageEl)
            }
        }, 300)
    }, 3000)
}

// ==================== 本地双人模式 ====================
function startLocalMode() {
    initBoard()
    infoBar.textContent = '黑方先手'
    restartBtn.style.display = 'none'
}

// ==================== 人机模式 ====================
async function startAIMode() {
    if (socket) { socket.disconnect(); socket = null }
    myColor = 'black'

    try {
        const response = await fetch(`${API_BASE_URL}/api/room/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'ai', difficulty: aiDifficulty })
        })
        const data = await response.json()
        roomId = data.roomId

        socket = io(WS_BASE_URL, {
            path: "/socket.io/",
            transports: ["websocket", "polling"]
        })
        initSocialEvents()

        socket.on('connect', () => {
            console.log('AI模式连接成功:', socket.id)
            // 如果用户已登录，先发送认证
            if (window.authManager?.isAuthenticated && window.authManager.token) {
                socket.emit('authenticate', { token: window.authManager.token })
            }
            socket.emit('join', { room: roomId, color: 'black' })
        })

        socket.on('connect_error', (err) => {
            console.error('连接错误:', err.message)
            infoBar.textContent = '连接失败: ' + err.message
        })

        socket.on('start', () => {
            initBoard()
            infoBar.textContent = '你执黑，先手'
            restartBtn.style.display = 'none'
        })

        socket.on('state', (msg) => {
            board = msg.board
            currentPlayer = msg.currentPlayer  // 1=黑 2=白
            drawBoard()

            if (msg.gameOver) {
                gameOver = true
                if (msg.winner === 0) {
                    infoBar.textContent = '平局！'
                } else if (msg.winner === BLACK) {
                    infoBar.textContent = '你赢了！'
                } else {
                    infoBar.textContent = 'AI赢了！'
                }
                restartBtn.style.display = 'block'
                // 游戏结束，刷新统计数据（如果用户已登录）
                if (window.authManager?.isAuthenticated) {
                    window.statsManager.getStats().then(result => {
                        if (result.success && window.profileManager?.modal?.classList.contains('active')) {
                            // 如果个人主页正在显示，更新统计数据
                            window.profileManager.updateStats(result.stats)
                        }
                    })
                }
            } else {
                gameOver = false
                infoBar.textContent = currentPlayer === BLACK ? '你的回合（黑方）' : 'AI思考中...'
            }
        })

        socket.on('error', (err) => {
            console.error('Socket错误:', err)
            infoBar.textContent = err.message || '发生错误'
        })

    } catch (err) {
        console.error('创建AI房间失败:', err)
        infoBar.textContent = '连接AI失败，请重试'
    }
}

function sendAIMove(row, col) {
    if (socket && socket.connected) {
        socket.emit('move', { row, col })
    }
}

// ==================== 联机模式 ====================
async function createRoom() {
    // 检查当前模式是否为联机模式
    if (gameMode !== 'online') {
        showMessage('请在联机对战模式下创建房间', 'error')
        return
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/room/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'pvp' })
        })
        const data = await response.json()
        roomId = data.roomId
        roomInput.value = roomId
        infoBar.textContent = `房间号：${roomId}，等待对手加入...`
        connectWebSocket('black')
    } catch (err) {
        infoBar.textContent = '创建房间失败'
        console.error(err)
    }
}

async function joinRoom() {
    // 检查当前模式是否为联机模式
    if (gameMode !== 'online') {
        showMessage('请在联机对战模式下加入房间', 'error')
        return
    }

    const rid = roomInput.value.trim()
    if (!rid) {
        showMessage('请输入房间号', 'error')
        return
    }
    roomId = rid
    infoBar.textContent = '正在加入房间...'
    connectWebSocket('white')
}

function connectWebSocket(color) {
    myColor = color
    // 使用socket.io连接
    socket = io(WS_BASE_URL, {
        path: "/socket.io/",
        transports: ["websocket", "polling"],
        query: { room: roomId, color: color }
    })
    initSocialEvents()

    socket.on('connect', () => {
        console.log('Socket.IO已连接:', socket.id)
        // 如果用户已登录，先发送认证
        if (window.authManager?.isAuthenticated && window.authManager.token) {
            socket.emit('authenticate', { token: window.authManager.token })
        }
        // 发送加入房间事件
        socket.emit('join', { room: roomId, color })
    })

    socket.on('connect_error', (err) => {
        console.error('Socket.IO连接错误:', err.message)
        infoBar.textContent = '连接失败: ' + err.message
    })

    socket.on('error', (err) => {
        console.error('Socket.IO错误:', err)
        infoBar.textContent = '连接失败'
    })

    socket.on('disconnect', (reason) => {
        console.log('Socket.IO已断开:', reason)
    })

    socket.on('waiting', () => {
        infoBar.textContent = `房间号：${roomId}，等待对手加入...`
    })

    socket.on('start', () => {
        initBoard()
        infoBar.textContent = '游戏开始！'
        updateInfo()
    })

    socket.on('state', (msg) => {
        board = msg.board
        currentPlayer = msg.currentPlayer  // 1=黑 2=白
        drawBoard()

        if (msg.gameOver) {
            gameOver = true
            if (msg.winner === 0) {
                infoBar.textContent = '平局！'
            } else {
                const winnerName = msg.winner === BLACK ? '黑方' : '白方'
                const isMe = (msg.winner === BLACK && myColor === 'black') ||
                             (msg.winner === WHITE && myColor === 'white')
                infoBar.textContent = isMe ? `你赢了！（${winnerName}）` : `${winnerName}获胜！`
            }
            restartBtn.style.display = 'block'
            // 游戏结束，刷新统计数据（如果用户已登录）
            if (window.authManager?.isAuthenticated) {
                window.statsManager.getStats().then(result => {
                    if (result.success && window.profileManager?.modal?.classList.contains('active')) {
                        // 如果个人主页正在显示，更新统计数据
                        window.profileManager.updateStats(result.stats)
                    }
                })
            }
        } else {
            gameOver = false
            updateInfo()
        }
    })

    socket.on('opponentLeft', () => {
        infoBar.textContent = '对手已断开连接'
        gameOver = true
    })
}

function sendMove(row, col) {
    if (socket && socket.connected) {
        socket.emit('move', { row, col })
    }
}

// ==================== 事件监听 ====================
canvas.addEventListener('click', (e) => {
    if (gameOver) return

    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    const col = Math.round((x - CELL_SIZE) / CELL_SIZE)
    const row = Math.round((y - CELL_SIZE) / CELL_SIZE)

    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return
    if (board[row][col] !== EMPTY) return

    if (gameMode === 'local') {
        makeMove(row, col)
    } else if (gameMode === 'ai') {
        // AI模式：只有黑方（玩家）回合才能点击，落子后通过socket发给后端
        if (currentPlayer === BLACK && !gameOver) {
            if (board[row][col] === EMPTY && socket && socket.connected) {
                sendAIMove(row, col)
            }
        }
    } else if (gameMode === 'online') {
        if (makeMove(row, col)) {
            sendMove(row, col)
        }
    }
})

// 模式切换
document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'))
        btn.classList.add('active')
        gameMode = btn.dataset.mode

        difficultySelector.style.display = gameMode === 'ai' ? 'flex' : 'none'
        roomSection.style.display = gameMode === 'online' ? 'block' : 'none'

        if (socket) {
            socket.disconnect()
            socket = null
        }
        myColor = null
        roomId = null

        if (gameMode === 'local') {
            startLocalMode()
        } else if (gameMode === 'ai') {
            startAIMode()
        } else {
            initBoard()
            infoBar.textContent = '创建或加入房间开始游戏'
        }
    })
})

// 难度切换
document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'))
        btn.classList.add('active')
        aiDifficulty = parseInt(btn.dataset.diff)
    })
})

createRoomBtn.addEventListener('click', createRoom)
joinRoomBtn.addEventListener('click', joinRoom)

restartBtn.addEventListener('click', () => {
    if (gameMode === 'online' && socket) {
        socket.emit('restart')
        gameOver = false // 重置游戏状态
    } else {
        if (gameMode === 'local') startLocalMode()
        else if (gameMode === 'ai') startAIMode()
    }
})

// 初始化
updateCanvasSize() // 初始设置Canvas大小
initBoard()
infoBar.textContent = '黑方先手'

// 初始化用户界面
initUserInterface()

// 初始隐藏房间模块和难度选择器
difficultySelector.style.display = 'none'
roomSection.style.display = 'none'

// 初始化连接状态
initConnectionStatus()

// ==================== 服务器连接状态 ====================
function initConnectionStatus() {
    // 初始状态
    updateConnectionStatus('connecting', '连接中...')

    // 立即检查一次
    checkServerConnection()

    // 每10秒检查一次
    setInterval(checkServerConnection, 10000)

    // 监听socket连接状态变化
    if (socket) {
        socket.on('connect', () => {
            updateConnectionStatus('connected', '已连接')
        })
        socket.on('disconnect', () => {
            updateConnectionStatus('disconnected', '连接断开')
        })
    }
}

async function checkServerConnection() {
    try {
        // 尝试访问一个简单的API端点
        const response = await fetch(`${API_BASE_URL}/api/room/create`, {
            method: 'HEAD',
            mode: 'cors',
            cache: 'no-cache'
        })
        if (response.ok) {
            updateConnectionStatus('connected', '服务器在线')
        } else {
            updateConnectionStatus('disconnected', '服务器错误')
        }
    } catch (error) {
        updateConnectionStatus('disconnected', '服务器离线')
    }
}

function updateConnectionStatus(status, text) {
    if (!connectionStatus) return
    // 移除所有状态类
    connectionStatus.classList.remove('connected', 'disconnected', 'connecting')
    // 添加新状态类
    connectionStatus.classList.add(status)
    // 更新文本
    const textSpan = connectionStatus.querySelector('.status-text')
    if (textSpan) textSpan.textContent = text
}

// ==================== 社交事件监听 ====================
function initSocialEvents() {
    if (!socket) return

    // 好友状态更新（保留，用于在个人主页显示时更新好友列表）
    socket.on('friend_status', (data) => {
        console.log('好友状态更新:', data)
        // 更新好友列表中的在线状态（如果个人主页正在显示）
        if (window.profileManager?.modal?.classList.contains('active')) {
            // 重新加载好友列表以更新状态
            window.friendsManager.getFriends().then(result => {
                if (result.success) {
                    window.profileManager.updateFriendsList(result.friends)
                }
            })
        }
    })

    // 收到游戏邀请（游戏WebSocket也可能收到邀请，但由社交WebSocket处理，此处忽略）
    // socket.on('game_invite', (data) => {
    //     console.log('收到游戏邀请:', data)
    //     const { inviteId, fromUserId } = data
    //     // 显示邀请对话框
    //     if (confirm(`收到来自用户 ${fromUserId} 的游戏邀请，是否接受？`)) {
    //         socket.emit('respond_invite', { inviteId, fromUserId, accept: true })
    //     } else {
    //         socket.emit('respond_invite', { inviteId, fromUserId, accept: false })
    //     }
    // })

    // 认证成功（游戏WebSocket认证）
    socket.on('authenticated', (data) => {
        console.log('WebSocket认证成功:', data)
    })

    // 认证错误
    socket.on('auth_error', (data) => {
        console.error('WebSocket认证失败:', data)
    })

    // 邀请已发送确认
    socket.on('invite_sent', (data) => {
        console.log('邀请已发送:', data)
        if (typeof showMessage === 'function') {
            showMessage('游戏邀请已发送，等待对方接受...', 'info')
        }
    })

    // 邀请被接受
    socket.on('invite_accepted', (data) => {
        console.log('邀请被接受:', data)
        // 转发到全局事件总线，与社交socket处理一致
        window.dispatchEvent(new CustomEvent('social_invite_accepted', { detail: data }))
    })

    // 邀请被拒绝
    socket.on('invite_rejected', (data) => {
        console.log('邀请被拒绝:', data)
        if (typeof showMessage === 'function') {
            showMessage('对方拒绝了游戏邀请', 'error')
        }
    })
}

// 监听社交邀请接受事件
window.addEventListener('social_invite_accepted', (event) => {
    const data = event.detail
    console.log('收到社交邀请接受事件:', data)
    const { inviteId, roomId: newRoomId, color } = data
    showMessage('对方已接受邀请，正在加入房间...', 'success')
    // 自动加入房间
    if (gameMode !== 'online') {
        // 切换到联机模式
        document.querySelector(`.mode-btn[data-mode="online"]`)?.click()
    }
    // 设置房间ID并加入
    roomId = newRoomId
    myColor = color
    // 重新连接WebSocket（如果需要）
    if (socket) {
        socket.disconnect()
        socket = null
    }
    connectWebSocket(color)
})
