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

        socket.on('connect', () => {
            console.log('AI模式连接成功:', socket.id)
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
            } else {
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
    const rid = roomInput.value.trim()
    if (!rid) {
        alert('请输入房间号')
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

    socket.on('connect', () => {
        console.log('Socket.IO已连接:', socket.id)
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
        } else {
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
    } else {
        if (gameMode === 'local') startLocalMode()
        else if (gameMode === 'ai') startAIMode()
    }
})

// 初始化
updateCanvasSize() // 初始设置Canvas大小
initBoard()
infoBar.textContent = '黑方先手'
