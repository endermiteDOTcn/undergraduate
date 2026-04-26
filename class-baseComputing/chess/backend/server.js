// ==================== 全局配置 ====================
// 生产环境修改这里
// const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main.exe'  // Windows
const CANGJIE_EXECUTABLE = './cangjie-engine/target/release/bin/main'  // Linux

import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import cors from 'cors'
import { spawn } from 'child_process'
import { randomBytes } from 'crypto'
import jwt from 'jsonwebtoken'
import * as db from './database.js'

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

// ==================== JWT配置 ====================
const JWT_SECRET = 'g?We=Tw{Y;b_:F/i2*vhTLIVvS=l|/N-%Z07aRL5>;H' // 生产环境请更换
const JWT_EXPIRES_IN = '7d'

// 认证中间件
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization']
    const token = authHeader && authHeader.split(' ')[1]

    if (!token) {
        return res.status(401).json({ success: false, error: '未提供认证令牌' })
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ success: false, error: '令牌无效或已过期' })
        }
        req.user = user
        next()
    })
}

// ==================== 数据结构 ====================
const rooms = new Map()  // roomId -> { mode, players, board, currentPlayer, gameOver }
const userSockets = new Map()  // userId -> Set of socket.id
const socketUsers = new Map()  // socket.id -> userId
const gameInvitations = new Map()  // inviteId -> invitation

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

// 保存游戏记录（如果玩家已登录）
async function saveGameIfNeeded(roomId, winner) {
    const roomData = rooms.get(roomId)
    if (!roomData || !roomData.gameOver) return

    // 提取玩家ID（userId）
    let player1Id = 0  // AI模式中player2Id为0
    let player2Id = 0
    let player1Color = 'black'
    let player2Color = 'white'

    // 根据模式确定玩家ID
    if (roomData.mode === 'pvp') {
        // PVP模式：两个玩家
        roomData.players.forEach(player => {
            if (player.color === 'black' && player.userId) {
                player1Id = player.userId
            } else if (player.color === 'white' && player.userId) {
                player2Id = player.userId
            }
        })
    } else if (roomData.mode === 'ai') {
        // AI模式：只有玩家1（黑方），AI为player2Id=0
        const player = roomData.players.find(p => p.color === 'black')
        if (player && player.userId) {
            player1Id = player.userId
        }
        player2Id = 0  // AI
    } else {
        // 本地模式不保存
        return
    }

    // 如果没有登录玩家，则不保存
    if (player1Id === 0 && player2Id === 0) return

    // 确定胜者ID
    let winnerId = 0
    if (winner === 1) {
        winnerId = player1Id
    } else if (winner === 2) {
        winnerId = player2Id
    } else {
        winnerId = 0  // 平局
    }

    // 准备游戏数据
    const gameData = {
        roomId,
        player1Id,
        player2Id,
        winnerId,
        boardState: roomData.board,
        moves: [],  // 暂不记录落子序列
        difficulty: roomData.difficulty || 1,
        gameMode: roomData.mode
    }

    try {
        await db.saveGameRecord(gameData)
        console.log(`游戏记录已保存: 房间 ${roomId}, 胜者 ${winnerId}`)
    } catch (error) {
        console.error('保存游戏记录失败:', error)
    }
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

// 通知好友在线状态变化
async function notifyFriendsOnlineStatus(userId, isOnline) {
    try {
        const friends = await db.getFriends(userId)

        friends.forEach(friend => {
            const friendSocketSet = userSockets.get(friend.id)
            if (friendSocketSet && friendSocketSet.size > 0) {
                // 获取第一个socket.id（任意一个）
                const friendSocketId = friendSocketSet.values().next().value
                io.to(friendSocketId).emit('friend_status', {
                    userId,
                    online: isOnline,
                    status: isOnline ? 'online' : 'offline'
                })
            }
        })
    } catch (error) {
        console.error('通知好友状态失败:', error)
    }
}

// 向用户发送其所有好友的当前在线状态
async function sendFriendsOnlineStatusToUser(userId, socketId) {
    try {
        const friends = await db.getFriends(userId)

        friends.forEach(friend => {
            const friendStatus = db.getUserOnlineStatus(friend.id)
            // 通过指定socketId发送给该用户
            io.to(socketId).emit('friend_status', {
                userId: friend.id,
                online: friendStatus.online,
                status: friendStatus.status
            })
        })
    } catch (error) {
        console.error('发送好友在线状态失败:', error)
    }
}

// 发送游戏邀请
async function sendGameInvitation(fromUserId, toUserId, fromSocketId = null) {
    console.log(`sendGameInvitation: fromUserId=${fromUserId}, toUserId=${toUserId}, fromSocketId=${fromSocketId}`)
    const toSocketSet = userSockets.get(toUserId)
    console.log(`sendGameInvitation: toSocketSet=${toSocketSet ? toSocketSet.size : 'none'}`)
    const fromSocketSet = userSockets.get(fromUserId)
    console.log(`sendGameInvitation: fromSocketSet=${fromSocketSet ? fromSocketSet.size : 'none'}`)

    // 检查邀请方是否在线（至少有一个socket连接）
    if (!fromSocketSet || fromSocketSet.size === 0) {
        console.error(`sendGameInvitation: 邀请方 ${fromUserId} 不在线`)
        return { success: false, error: '邀请方不在线' }
    }

    // 检查接收方是否在线，如果toSocketSet为空，记录警告但仍尝试通过房间发送
    if (!toSocketSet || toSocketSet.size === 0) {
        console.warn(`sendGameInvitation: 好友 ${toUserId} 的userSockets为空，但可能已通过房间在线，尝试通过房间发送邀请`)
    }

    // 确定邀请方的socket ID
    let actualFromSocketId = fromSocketId
    if (!actualFromSocketId || !fromSocketSet.has(actualFromSocketId)) {
        // 如果未提供或无效，使用第一个socket ID
        actualFromSocketId = fromSocketSet.values().next().value
        console.log(`sendGameInvitation: 使用默认socket ID: ${actualFromSocketId}`)
    }
    console.log(`sendGameInvitation: actualFromSocketId=${actualFromSocketId}`)

    // 生成邀请ID
    const inviteId = randomBytes(8).toString('hex')
    console.log(`sendGameInvitation: inviteId=${inviteId}`)

    // 获取邀请方用户名
    let fromUsername = `用户${fromUserId}`
    try {
        const user = await db.getUserById(fromUserId)
        if (user && user.username) {
            fromUsername = user.username
        }
        console.log(`sendGameInvitation: fromUsername=${fromUsername}`)
    } catch (error) {
        console.error(`sendGameInvitation: 获取用户${fromUserId}信息失败:`, error)
        // 使用默认用户名
    }

    // 存储邀请信息（临时）
    const invitation = {
        id: inviteId,
        fromUserId,
        fromUsername,
        toUserId,
        createdAt: Date.now(),
        status: 'pending'
    }
    gameInvitations.set(inviteId, invitation)

    // 发送邀请给接收方（通过用户ID房间发送，确保所有连接的socket都能收到）
    console.log(`sendGameInvitation: 通过房间发送 game_invite 给用户 ${toUserId}`)
    io.to(toUserId.toString()).emit('game_invite', {
        inviteId,
        fromUserId,
        fromUsername,
        fromSocketId: actualFromSocketId,
        timestamp: invitation.createdAt
    })

    // 获取接收方用户名
    let toUsername = `用户${toUserId}`
    try {
        const user = await db.getUserById(toUserId)
        if (user && user.username) {
            toUsername = user.username
        }
        console.log(`sendGameInvitation: toUsername=${toUsername}`)
    } catch (error) {
        console.error(`sendGameInvitation: 获取用户${toUserId}信息失败:`, error)
        // 使用默认用户名
    }

    // 发送确认给邀请方（只发送给一个socket，避免重复通知）
    console.log(`sendGameInvitation: 发送 invite_sent 到 socket ${actualFromSocketId}`)
    io.to(actualFromSocketId).emit('invite_sent', {
        inviteId,
        toUserId,
        toUsername,
        timestamp: invitation.createdAt
    })

    return { success: true, inviteId }
}

// 处理游戏邀请响应
function respondToGameInvitation(inviteId, fromUserId, toUserId, accept) {
    // 验证邀请
    const invitation = gameInvitations.get(inviteId)
    if (!invitation) {
        return { success: false, error: '邀请不存在或已过期' }
    }
    if (invitation.status !== 'pending') {
        return { success: false, error: '邀请已被处理' }
    }
    if (invitation.fromUserId !== fromUserId || invitation.toUserId !== toUserId) {
        return { success: false, error: '邀请信息不匹配' }
    }

    const fromSocketSet = userSockets.get(fromUserId)
    const toSocketSet = userSockets.get(toUserId)

    // 检查用户是否在线（通过userSockets），如果为空记录警告但仍尝试通过房间发送
    if (!fromSocketSet || fromSocketSet.size === 0) {
        console.warn(`respondToGameInvitation: 邀请方 ${fromUserId} 的userSockets为空，但可能已通过房间在线`)
    }
    if (!toSocketSet || toSocketSet.size === 0) {
        console.warn(`respondToGameInvitation: 接收方 ${toUserId} 的userSockets为空，但可能已通过房间在线`)
    }

    // 更新邀请状态
    invitation.status = accept ? 'accepted' : 'rejected'
    gameInvitations.set(inviteId, invitation)

    if (accept) {
        // 创建PVP房间
        const roomId = generateRoomId()
        rooms.set(roomId, {
            mode: 'pvp',
            difficulty: 1,
            players: [],
            board: initBoard(),
            currentPlayer: 1,
            gameOver: false,
            invited: true,
            inviteId: inviteId
        })

        // 通知双方加入房间（通过用户ID房间发送）
        io.to(fromUserId.toString()).emit('invite_accepted', {
            inviteId,
            roomId,
            color: 'black'  // 邀请方执黑
        })

        io.to(toUserId.toString()).emit('invite_accepted', {
            inviteId,
            roomId,
            color: 'white'  // 被邀请方执白
        })

        // 邀请处理完成，可删除或保留一段时间
        setTimeout(() => gameInvitations.delete(inviteId), 60000) // 1分钟后清理

        return { success: true, roomId }
    } else {
        // 通知邀请方被拒绝（通过用户ID房间发送）
        io.to(fromUserId.toString()).emit('invite_rejected', {
            inviteId,
            byUserId: toUserId
        })

        // 邀请处理完成，可删除或保留一段时间
        setTimeout(() => gameInvitations.delete(inviteId), 60000)

        return { success: true, accepted: false }
    }
}

// ==================== HTTP API ====================
// 创建房间 - HEAD 方法用于健康检查
app.head('/api/room/create', (req, res) => {
    res.status(200).end();
});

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
    let userId = null  // 用户ID，认证后设置

    // 用户认证
    socket.on('authenticate', (data) => {
        try {
            const { token } = data
            if (!token) {
                socket.emit('auth_error', { message: '未提供令牌' })
                return
            }

            jwt.verify(token, JWT_SECRET, (err, user) => {
                if (err) {
                    socket.emit('auth_error', { message: '令牌无效或已过期' })
                    return
                }

                userId = user.userId
                // 添加到用户socket集合
                if (!userSockets.has(userId)) {
                    userSockets.set(userId, new Set())
                }
                userSockets.get(userId).add(socket.id)
                socketUsers.set(socket.id, userId)

                // 加入以用户ID命名的房间，便于私发消息
                socket.join(userId.toString())

                // 更新在线状态
                db.userOnline(userId, socket.id)

                console.log(`用户认证成功: ${user.username} (${userId})`)
                socket.emit('authenticated', { userId: user.userId, username: user.username })

                // 通知好友用户上线
                notifyFriendsOnlineStatus(userId, true)
                // 向当前用户发送其所有好友的在线状态
                sendFriendsOnlineStatusToUser(userId, socket.id)
            })
        } catch (error) {
            console.error('认证错误:', error)
            socket.emit('auth_error', { message: '认证失败' })
        }
    })

    // 发送游戏邀请
    socket.on('invite_friend', async (data) => {
        console.log(`收到 invite_friend 事件: socket.id=${socket.id}, userId=${userId}, data=`, data)
        if (!userId) {
            console.error('invite_friend: 用户未登录')
            socket.emit('error', { message: '请先登录' })
            return
        }

        const { toUserId } = data
        if (!toUserId) {
            console.error('invite_friend: 未指定toUserId')
            socket.emit('error', { message: '请指定好友ID' })
            return
        }

        // 确保toUserId是数字类型，与userSockets键类型一致
        const toUserIdNum = parseInt(toUserId, 10)
        if (isNaN(toUserIdNum)) {
            console.error('invite_friend: toUserId无效', toUserId)
            socket.emit('error', { message: '好友ID格式错误' })
            return
        }

        console.log(`invite_friend: 调用sendGameInvitation(${userId}, ${toUserIdNum}, ${socket.id})`)
        try {
            const result = await sendGameInvitation(userId, toUserIdNum, socket.id)
            if (!result.success) {
                console.error(`invite_friend: 发送邀请失败: ${result.error}`)
                socket.emit('error', { message: result.error })
            } else {
                console.log(`invite_friend: 邀请发送成功，inviteId=${result.inviteId}`)
            }
        } catch (error) {
            console.error(`invite_friend: 发送邀请时发生错误:`, error)
            socket.emit('error', { message: '发送邀请失败，请稍后重试' })
        }
    })

    // 响应游戏邀请
    socket.on('respond_invite', (data) => {
        if (!userId) {
            socket.emit('error', { message: '请先登录' })
            return
        }

        const { inviteId, accept } = data
        if (!inviteId) {
            socket.emit('error', { message: '请指定邀请ID' })
            return
        }

        // 根据邀请ID找到邀请信息
        const invitation = gameInvitations.get(inviteId)
        if (!invitation) {
            socket.emit('error', { message: '邀请不存在或已过期' })
            return
        }
        if (invitation.status !== 'pending') {
            socket.emit('error', { message: '邀请已被处理' })
            return
        }
        // 验证当前用户是否为接收者
        if (invitation.toUserId !== userId) {
            socket.emit('error', { message: '无权处理此邀请' })
            return
        }

        const result = respondToGameInvitation(inviteId, invitation.fromUserId, invitation.toUserId, accept)
        if (!result.success) {
            socket.emit('error', { message: result.error })
        }
    })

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

        // 优先从socketUsers Map获取用户ID（确保认证后可用）
        const authenticatedUserId = socketUsers.get(socket.id) || userId

        // PVP模式
        if (roomData.mode === 'pvp') {
            if (roomData.players.length >= 2) {
                socket.emit('error', { message: '房间已满' })
                return
            }

            roomData.players.push({
                id: socket.id,
                userId: authenticatedUserId,  // 使用认证的用户ID
                color
            })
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
            roomData.players.push({
                id: socket.id,
                userId: authenticatedUserId,  // 使用认证的用户ID
                color: 'black'
            })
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
                // 保存游戏记录
                saveGameIfNeeded(currentRoom, roomData.currentPlayer)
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
                // 保存游戏记录（平局）
                saveGameIfNeeded(currentRoom, 0)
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
                        // 保存游戏记录（AI获胜）
                        saveGameIfNeeded(currentRoom, 2)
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

        // 用户离线处理
        if (userId) {
            socketUsers.delete(socket.id)
            // 从用户socket集合中移除
            const userSocketSet = userSockets.get(userId)
            if (userSocketSet) {
                userSocketSet.delete(socket.id)
                // 如果集合为空，则用户完全离线
                if (userSocketSet.size === 0) {
                    userSockets.delete(userId)
                    db.userOffline(userId)
                    notifyFriendsOnlineStatus(userId, false)
                }
            } else {
                // 没有集合，直接标记离线
                db.userOffline(userId)
                notifyFriendsOnlineStatus(userId, false)
            }
        }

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

// ==================== 用户认证API ====================

// 用户注册
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, password, email } = req.body

        if (!username || !password) {
            return res.status(400).json({ success: false, error: '用户名和密码必填' })
        }

        const result = await db.registerUser(username, password, email)

        if (!result.success) {
            return res.status(400).json(result)
        }

        // 生成JWT令牌
        const token = jwt.sign(
            { userId: result.userId, username },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES_IN }
        )

        res.json({ success: true, token, userId: result.userId, username })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 用户登录
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body

        if (!username || !password) {
            return res.status(400).json({ success: false, error: '用户名和密码必填' })
        }

        const result = await db.authenticateUser(username, password)

        if (!result.success) {
            return res.status(401).json(result)
        }

        // 生成JWT令牌
        const token = jwt.sign(
            { userId: result.userId, username: result.username },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES_IN }
        )

        res.json({
            success: true,
            token,
            userId: result.userId,
            username: result.username
        })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 获取当前用户信息
app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const user = await db.getUserById(req.user.userId)

        if (!user) {
            return res.status(404).json({ success: false, error: '用户不存在' })
        }

        res.json({ success: true, user })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 搜索用户
app.get('/api/users/search', authenticateToken, async (req, res) => {
    try {
        const { q } = req.query

        if (!q || q.length < 2) {
            return res.status(400).json({ success: false, error: '搜索关键词至少2个字符' })
        }

        const users = await db.searchUsers(q, req.user.userId)
        res.json({ success: true, users })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// ==================== 好友管理API ====================

// 发送好友请求
app.post('/api/friends/request', authenticateToken, async (req, res) => {
    try {
        const { toUserId } = req.body

        if (!toUserId) {
            return res.status(400).json({ success: false, error: '请指定好友ID' })
        }

        const result = await db.sendFriendRequest(req.user.userId, toUserId)

        if (!result.success) {
            return res.status(400).json(result)
        }

        res.json({ success: true, requestId: result.requestId })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 处理好友请求
app.post('/api/friends/respond', authenticateToken, async (req, res) => {
    try {
        const { requestId, accept } = req.body

        if (!requestId) {
            return res.status(400).json({ success: false, error: '请指定请求ID' })
        }

        const result = await db.respondToFriendRequest(requestId, req.user.userId, accept)

        if (!result.success) {
            return res.status(400).json(result)
        }

        res.json({ success: true, accepted: result.accepted })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 获取好友列表
app.get('/api/friends/list', authenticateToken, async (req, res) => {
    try {
        const friends = await db.getFriends(req.user.userId)

        // 获取在线状态
        const friendIds = friends.map(f => f.id)
        const onlineStatus = db.getBulkOnlineStatus(friendIds)

        const friendsWithStatus = friends.map(friend => ({
            ...friend,
            online: onlineStatus[friend.id]?.online || false,
            status: onlineStatus[friend.id]?.status || 'offline'
        }))

        res.json({ success: true, friends: friendsWithStatus })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 获取好友请求列表
app.get('/api/friends/requests', authenticateToken, async (req, res) => {
    try {
        const requests = await db.getFriendRequests(req.user.userId)
        res.json({ success: true, requests })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// ==================== 战绩API ====================

// 获取用户游戏记录
app.get('/api/games/history', authenticateToken, async (req, res) => {
    try {
        const { limit } = req.query
        const games = await db.getUserGames(req.user.userId, limit || 20)
        res.json({ success: true, games })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 获取用户统计数据
app.get('/api/stats', authenticateToken, async (req, res) => {
    try {
        const user = await db.getUserById(req.user.userId)

        if (!user || !user.stats) {
            return res.status(404).json({ success: false, error: '用户数据不存在' })
        }

        res.json({ success: true, stats: user.stats })
    } catch (error) {
        res.status(500).json({ success: false, error: error.message })
    }
})

// 保存游戏记录（内部调用，不对外公开）
async function saveGameRecord(gameData) {
    return await db.saveGameRecord(gameData)
}

// ==================== 启动服务器 ====================
// 初始化数据库
(async () => {
    try {
        await db.initDatabase()
        console.log('数据库初始化完成')
    } catch (error) {
        console.error('数据库初始化失败:', error)
        process.exit(1)
    }
})()

const PORT = 8647
server.listen(PORT, () => {
    console.log(`五子棋后端服务运行在: http://localhost:${PORT}`)
    console.log(`仓颉引擎路径: ${CANGJIE_EXECUTABLE}`)
})
