// ==================== 全局配置 ====================
// 生产环境修改这里
const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main.exe'  // Windows
// const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main'  // Linux

import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import cors from 'cors'
import { spawn } from 'child_process'
import { randomBytes } from 'crypto'

const app = express()
const server = createServer(app)
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
})

app.use(cors())
app.use(express.json())

// ==================== 数据结构 ====================
const rooms = new Map()  // roomId -> { mode, players, board, currentPlayer, gameOver }

// ==================== 工具函数 ====================
function generateRoomId() {
    return randomBytes(4).toString('hex').toUpperCase()
}

function initBoard() {
    const board = []
    for (let i = 0; i < 15; i++) {
        board[i] = []
        for (let j = 0; j < 15; j++) {
            board[i][j] = 0
        }
    }
    return board
}

// 调用仓颉程序
function callCangjieEngine(action, data) {
    return new Promise((resolve, reject) => {
        const child = spawn(CANGJIE_EXECUTABLE, [action, JSON.stringify(data)])
        let stdout = ''
        let stderr = ''

        child.stdout.on('data', (data) => {
            stdout += data.toString()
        })

        child.stderr.on('data', (data) => {
            stderr += data.toString()
        })

        child.on('close', (code) => {
            if (code !== 0) {
                reject(new Error(`仓颉程序错误: ${stderr}`))
            } else {
                try {
                    resolve(JSON.parse(stdout))
                } catch (e) {
                    reject(new Error(`解析仓颉输出失败: ${stdout}`))
                }
            }
        })

        child.on('error', (err) => {
            reject(new Error(`启动仓颉程序失败: ${err.message}`))
        })
    })
}

// ==================== HTTP API ====================
// 创建房间
app.post('/api/room/create', async (req, res) => {
    try {
        const { mode, difficulty } = req.body
        const roomId = generateRoomId()

        rooms.set(roomId, {
            mode: mode || 'pvp',
            difficulty: difficulty || 1,
            players: [],
            board: initBoard(),
            currentPlayer: 1,  // 1=黑方, 2=白方
            gameOver: false
        })

        res.json({ success: true, roomId })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// ==================== WebSocket ====================
io.on('connection', (socket) => {
    console.log(`客户端连接: ${socket.id}`)

    let currentRoom = null
    let playerColor = null

    // 加入房间
    socket.on('join', async (data) => {
        const { room, color } = data

        if (!rooms.has(room)) {
            socket.emit('error', { message: '房间不存在' })
            return
        }

        const roomData = rooms.get(room)
        currentRoom = room
        playerColor = color

        // PVP模式
        if (roomData.mode === 'pvp') {
            if (roomData.players.length >= 2) {
                socket.emit('error', { message: '房间已满' })
                return
            }

            roomData.players.push({ id: socket.id, color })
            socket.join(room)

            if (roomData.players.length === 1) {
                socket.emit('waiting')
            } else {
                io.to(room).emit('start', {
                    board: roomData.board,
                    currentPlayer: roomData.currentPlayer
                })
            }
        }
        // AI模式
        else if (roomData.mode === 'ai') {
            roomData.players.push({ id: socket.id, color: 'black' })
            socket.join(room)
            socket.emit('start', {
                board: roomData.board,
                currentPlayer: roomData.currentPlayer
            })
        }
    })

    // 落子
    socket.on('move', async (data) => {
        if (!currentRoom || !rooms.has(currentRoom)) {
            return
        }

        const roomData = rooms.get(currentRoom)
        const { row, col } = data

        // 验证落子
        if (roomData.board[row][col] !== 0 || roomData.gameOver) {
            return
        }

        // 落子
        roomData.board[row][col] = roomData.currentPlayer

        // 调用仓颉检查胜负
        try {
            const result = await callCangjieEngine('checkWin', {
                board: roomData.board,
                row,
                col,
                player: roomData.currentPlayer
            })

            if (result.win) {
                roomData.gameOver = true
                io.to(currentRoom).emit('state', {
                    board: roomData.board,
                    currentPlayer: roomData.currentPlayer,
                    gameOver: true,
                    winner: roomData.currentPlayer
                })
                return
            }

            // 检查平局
            let full = true
            for (let i = 0; i < 15; i++) {
                for (let j = 0; j < 15; j++) {
                    if (roomData.board[i][j] === 0) {
                        full = false
                        break
                    }
                }
                if (!full) break
            }

            if (full) {
                roomData.gameOver = true
                io.to(currentRoom).emit('state', {
                    board: roomData.board,
                    currentPlayer: roomData.currentPlayer,
                    gameOver: true,
                    winner: 0
                })
                return
            }

            // 切换玩家
            roomData.currentPlayer = roomData.currentPlayer === 1 ? 2 : 1

            // AI模式 - AI落子
            if (roomData.mode === 'ai' && roomData.currentPlayer === 2) {
                const aiMove = await callCangjieEngine('aiMove', {
                    board: roomData.board,
                    difficulty: roomData.difficulty
                })

                if (aiMove.row !== undefined && aiMove.col !== undefined) {
                    roomData.board[aiMove.row][aiMove.col] = 2

                    // 检查AI是否获胜
                    const aiResult = await callCangjieEngine('checkWin', {
                        board: roomData.board,
                        row: aiMove.row,
                        col: aiMove.col,
                        player: 2
                    })

                    if (aiResult.win) {
                        roomData.gameOver = true
                        io.to(currentRoom).emit('state', {
                            board: roomData.board,
                            currentPlayer: 2,
                            gameOver: true,
                            winner: 2
                        })
                        return
                    }

                    roomData.currentPlayer = 1
                }
            }

            // 广播状态
            io.to(currentRoom).emit('state', {
                board: roomData.board,
                currentPlayer: roomData.currentPlayer,
                gameOver: false
            })

        } catch (error) {
            console.error('仓颉引擎错误:', error)
            socket.emit('error', { message: '游戏逻辑错误' })
        }
    })

    // 重新开始
    socket.on('restart', () => {
        if (!currentRoom || !rooms.has(currentRoom)) {
            return
        }

        const roomData = rooms.get(currentRoom)
        roomData.board = initBoard()
        roomData.currentPlayer = 1
        roomData.gameOver = false

        io.to(currentRoom).emit('state', {
            board: roomData.board,
            currentPlayer: roomData.currentPlayer,
            gameOver: false
        })
    })

    // 断开连接
    socket.on('disconnect', () => {
        console.log(`客户端断开: ${socket.id}`)

        if (currentRoom && rooms.has(currentRoom)) {
            const roomData = rooms.get(currentRoom)
            roomData.players = roomData.players.filter(p => p.id !== socket.id)

            if (roomData.players.length === 0) {
                rooms.delete(currentRoom)
            } else {
                io.to(currentRoom).emit('opponentLeft', { message: '对手已离开' })
            }
        }
    })
})

// ==================== 启动服务器 ====================
const PORT = 8647
server.listen(PORT, () => {
    console.log(`五子棋后端服务运行在: http://localhost:${PORT}`)
    console.log(`仓颉引擎路径: ${CANGJIE_EXECUTABLE}`)
})
