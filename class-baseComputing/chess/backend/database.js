// ==================== 数据库模块 ====================
import sqlite3 from 'sqlite3'
import { open } from 'sqlite'
import bcrypt from 'bcrypt'

// 数据库文件路径
const DB_PATH = './gomoku.db'

// 打开数据库连接
let db = null

export async function initDatabase() {
    try {
        db = await open({
            filename: DB_PATH,
            driver: sqlite3.Database
        })
        console.log('数据库连接成功')

        // 创建用户表
        await db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                email TEXT UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                last_login TIMESTAMP
            )
        `)

        // 创建好友请求表
        await db.exec(`
            CREATE TABLE IF NOT EXISTS friend_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                from_user_id INTEGER NOT NULL,
                to_user_id INTEGER NOT NULL,
                status TEXT DEFAULT 'pending', -- pending/accepted/rejected
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (from_user_id) REFERENCES users(id),
                FOREIGN KEY (to_user_id) REFERENCES users(id),
                UNIQUE(from_user_id, to_user_id)
            )
        `)

        // 创建好友关系表（双向关系）
        await db.exec(`
            CREATE TABLE IF NOT EXISTS friendships (
                user_id INTEGER NOT NULL,
                friend_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (user_id, friend_id),
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (friend_id) REFERENCES users(id)
            )
        `)

        // 创建游戏记录表
        await db.exec(`
            CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                room_id TEXT NOT NULL,
                player1_id INTEGER NOT NULL, -- 黑方玩家ID
                player2_id INTEGER NOT NULL, -- 白方玩家ID（AI模式为0）
                winner_id INTEGER, -- 获胜者ID（0表示平局）
                board_state TEXT, -- JSON格式的最终棋盘状态
                moves TEXT, -- JSON格式的落子序列 [{row, col, player}]
                difficulty INTEGER DEFAULT 1, -- AI难度（仅AI模式）
                game_mode TEXT NOT NULL, -- 'pvp', 'ai', 'local'
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (player1_id) REFERENCES users(id),
                FOREIGN KEY (player2_id) REFERENCES users(id)
            )
        `)

        // 创建用户统计数据表
        await db.exec(`
            CREATE TABLE IF NOT EXISTS user_stats (
                user_id INTEGER PRIMARY KEY,
                total_games INTEGER DEFAULT 0,
                wins INTEGER DEFAULT 0,
                losses INTEGER DEFAULT 0,
                draws INTEGER DEFAULT 0,
                rating INTEGER DEFAULT 1000, -- ELO评分
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `)

        console.log('数据库表初始化完成')
        return db
    } catch (error) {
        console.error('数据库初始化失败:', error)
        throw error
    }
}

// 获取数据库实例
export function getDB() {
    if (!db) {
        throw new Error('数据库未初始化，请先调用initDatabase()')
    }
    return db
}

// ==================== 用户相关函数 ====================

// 用户注册
export async function registerUser(username, password, email = null) {
    const db = getDB()
    const passwordHash = await bcrypt.hash(password, 10)

    try {
        const result = await db.run(
            'INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)',
            [username, passwordHash, email]
        )

        // 初始化用户统计数据
        await db.run(
            'INSERT INTO user_stats (user_id) VALUES (?)',
            [result.lastID]
        )

        return { success: true, userId: result.lastID }
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT') {
            return { success: false, error: '用户名或邮箱已存在' }
        }
        return { success: false, error: error.message }
    }
}

// 用户登录验证
export async function authenticateUser(username, password) {
    const db = getDB()

    try {
        const user = await db.get(
            'SELECT id, username, password_hash FROM users WHERE username = ?',
            [username]
        )

        if (!user) {
            return { success: false, error: '用户不存在' }
        }

        const isValid = await bcrypt.compare(password, user.password_hash)
        if (!isValid) {
            return { success: false, error: '密码错误' }
        }

        // 更新最后登录时间
        await db.run(
            'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
            [user.id]
        )

        return {
            success: true,
            userId: user.id,
            username: user.username
        }
    } catch (error) {
        return { success: false, error: error.message }
    }
}

// 根据ID获取用户信息
export async function getUserById(userId) {
    const db = getDB()

    try {
        const user = await db.get(
            'SELECT id, username, email, created_at, last_login FROM users WHERE id = ?',
            [userId]
        )

        if (!user) {
            return null
        }

        // 获取用户统计数据
        const stats = await db.get(
            'SELECT total_games, wins, losses, draws, rating FROM user_stats WHERE user_id = ?',
            [userId]
        )

        return { ...user, stats }
    } catch (error) {
        console.error('获取用户信息失败:', error)
        return null
    }
}

// 根据用户名搜索用户
export async function searchUsers(query, currentUserId) {
    const db = getDB()

    try {
        const users = await db.all(
            `SELECT id, username, email
             FROM users
             WHERE (username LIKE ? OR email LIKE ?)
             AND id != ?
             LIMIT 20`,
            [`%${query}%`, `%${query}%`, currentUserId]
        )

        return users
    } catch (error) {
        console.error('搜索用户失败:', error)
        return []
    }
}

// ==================== 好友相关函数 ====================

// 发送好友请求
export async function sendFriendRequest(fromUserId, toUserId) {
    const db = getDB()

    try {
        // 检查是否已经是好友
        const existingFriendship = await db.get(
            'SELECT 1 FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)',
            [fromUserId, toUserId, toUserId, fromUserId]
        )

        if (existingFriendship) {
            return { success: false, error: '已经是好友关系' }
        }

        // 检查是否有未处理的请求
        const existingRequest = await db.get(
            'SELECT 1 FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND status = "pending"',
            [fromUserId, toUserId]
        )

        if (existingRequest) {
            return { success: false, error: '已发送过好友请求，等待对方处理' }
        }

        const result = await db.run(
            'INSERT INTO friend_requests (from_user_id, to_user_id) VALUES (?, ?)',
            [fromUserId, toUserId]
        )

        return { success: true, requestId: result.lastID }
    } catch (error) {
        return { success: false, error: error.message }
    }
}

// 处理好友请求
export async function respondToFriendRequest(requestId, fromUserId, accept) {
    const db = getDB()

    try {
        const request = await db.get(
            'SELECT * FROM friend_requests WHERE id = ? AND to_user_id = ? AND status = "pending"',
            [requestId, fromUserId]
        )

        if (!request) {
            return { success: false, error: '请求不存在或已处理' }
        }

        if (accept) {
            // 创建双向好友关系
            await db.run(
                'INSERT INTO friendships (user_id, friend_id) VALUES (?, ?)',
                [request.from_user_id, request.to_user_id]
            )
            await db.run(
                'INSERT INTO friendships (user_id, friend_id) VALUES (?, ?)',
                [request.to_user_id, request.from_user_id]
            )
        }

        // 更新请求状态
        await db.run(
            'UPDATE friend_requests SET status = ? WHERE id = ?',
            [accept ? 'accepted' : 'rejected', requestId]
        )

        return { success: true, accepted: accept }
    } catch (error) {
        return { success: false, error: error.message }
    }
}

// 获取好友列表
export async function getFriends(userId) {
    const db = getDB()

    try {
        const friends = await db.all(
            `SELECT u.id, u.username, u.last_login
             FROM friendships f
             JOIN users u ON f.friend_id = u.id
             WHERE f.user_id = ?`,
            [userId]
        )

        return friends
    } catch (error) {
        console.error('获取好友列表失败:', error)
        return []
    }
}

// 获取好友请求列表（收到的）
export async function getFriendRequests(userId) {
    const db = getDB()

    try {
        const requests = await db.all(
            `SELECT fr.id, fr.from_user_id, fr.status, fr.created_at, u.username as from_username
             FROM friend_requests fr
             JOIN users u ON fr.from_user_id = u.id
             WHERE fr.to_user_id = ? AND fr.status = "pending"
             ORDER BY fr.created_at DESC`,
            [userId]
        )

        return requests
    } catch (error) {
        console.error('获取好友请求失败:', error)
        return []
    }
}

// ==================== 游戏记录相关函数 ====================

// 保存游戏记录
export async function saveGameRecord(gameData) {
    const db = getDB()

    try {
        const {
            roomId,
            player1Id,
            player2Id,
            winnerId,
            boardState,
            moves,
            difficulty,
            gameMode
        } = gameData

        const result = await db.run(
            `INSERT INTO games
             (room_id, player1_id, player2_id, winner_id, board_state, moves, difficulty, game_mode)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                roomId,
                player1Id,
                player2Id,
                winnerId,
                JSON.stringify(boardState),
                JSON.stringify(moves),
                difficulty,
                gameMode
            ]
        )

        // 更新玩家统计数据
        if (player1Id > 0) {
            await updateUserStats(player1Id, winnerId, player2Id)
        }
        if (player2Id > 0) {
            await updateUserStats(player2Id, winnerId, player1Id)
        }

        return { success: true, gameId: result.lastID }
    } catch (error) {
        console.error('保存游戏记录失败:', error)
        return { success: false, error: error.message }
    }
}

// 更新用户统计数据
async function updateUserStats(userId, winnerId, opponentId) {
    const db = getDB()

    try {
        // 获取当前统计数据
        const stats = await db.get(
            'SELECT total_games, wins, losses, draws, rating FROM user_stats WHERE user_id = ?',
            [userId]
        )

        if (!stats) return

        // 初始化字段，确保不是null
        const currentWins = stats.wins || 0
        const currentLosses = stats.losses || 0
        const currentDraws = stats.draws || 0
        const currentTotal = stats.total_games || 0
        const currentRating = stats.rating || 1000

        const updates = {
            total_games: currentTotal + 1,
            wins: currentWins,
            losses: currentLosses,
            draws: currentDraws
        }

        // 判断结果：平局、胜利、失败（包括AI获胜）
        if (winnerId === 0) {
            // 平局或AI获胜
            if (opponentId === 0) {
                // AI模式，对手是AI（player2Id=0），winnerId=0表示AI获胜
                updates.losses = currentLosses + 1
            } else {
                // 真正的平局（双方玩家）
                updates.draws = currentDraws + 1
            }
        } else if (winnerId === userId) {
            updates.wins = currentWins + 1
        } else {
            updates.losses = currentLosses + 1
        }

        // 计算新的ELO评分（简化版）
        const ratingChange = calculateRatingChange(updates.wins, updates.losses, updates.draws)
        updates.rating = Math.max(100, currentRating + ratingChange)

        await db.run(
            `UPDATE user_stats
             SET total_games = ?, wins = ?, losses = ?, draws = ?, rating = ?
             WHERE user_id = ?`,
            [
                updates.total_games,
                updates.wins,
                updates.losses,
                updates.draws,
                updates.rating,
                userId
            ]
        )
    } catch (error) {
        console.error('更新用户统计数据失败:', error)
    }
}

// 简化版ELO评分变化计算
function calculateRatingChange(wins, losses, draws) {
    const total = wins + losses + draws
    if (total === 0) return 0

    const winRate = wins / total
    if (winRate > 0.7) return 10      // 高胜率，小幅提升
    if (winRate > 0.5) return 5       // 正常胜率，小幅提升
    if (winRate > 0.3) return 0       // 中等胜率，不变
    return -5                         // 低胜率，小幅降低
}

// 获取用户游戏记录
export async function getUserGames(userId, limit = 20) {
    const db = getDB()

    try {
        const games = await db.all(
            `SELECT g.*,
                    u1.username as player1_name,
                    u2.username as player2_name,
                    CASE
                        WHEN g.winner_id = 0 THEN '平局'
                        WHEN g.winner_id = g.player1_id THEN u1.username
                        WHEN g.winner_id = g.player2_id THEN u2.username
                        ELSE '未知'
                    END as winner_name
             FROM games g
             LEFT JOIN users u1 ON g.player1_id = u1.id
             LEFT JOIN users u2 ON g.player2_id = u2.id
             WHERE (g.player1_id = ? OR g.player2_id = ?)
             ORDER BY g.created_at DESC
             LIMIT ?`,
            [userId, userId, limit]
        )

        // 解析JSON数据
        return games.map(game => ({
            ...game,
            board_state: game.board_state ? JSON.parse(game.board_state) : null,
            moves: game.moves ? JSON.parse(game.moves) : []
        }))
    } catch (error) {
        console.error('获取用户游戏记录失败:', error)
        return []
    }
}

// ==================== 在线状态管理 ====================

// 内存中存储在线用户状态
const onlineUsers = new Map() // userId -> { socketId, lastActive }

// 用户上线
export function userOnline(userId, socketId) {
    onlineUsers.set(userId, {
        socketId,
        lastActive: Date.now(),
        status: 'online'
    })
}

// 用户离线
export function userOffline(userId) {
    onlineUsers.delete(userId)
}

// 获取用户在线状态
export function getUserOnlineStatus(userId) {
    const user = onlineUsers.get(userId)
    if (!user) {
        return { online: false, status: 'offline' }
    }

    // 检查是否活跃（5分钟内）
    const isActive = Date.now() - user.lastActive < 5 * 60 * 1000
    return {
        online: true,
        status: isActive ? 'online' : 'away',
        lastActive: user.lastActive
    }
}

// 获取多个用户的在线状态
export function getBulkOnlineStatus(userIds) {
    const result = {}
    userIds.forEach(userId => {
        result[userId] = getUserOnlineStatus(userId)
    })
    return result
}

// 更新用户活跃时间
export function updateUserActivity(userId) {
    const user = onlineUsers.get(userId)
    if (user) {
        user.lastActive = Date.now()
    }
}

// 获取所有在线用户
export function getOnlineUsers() {
    return Array.from(onlineUsers.keys())
}