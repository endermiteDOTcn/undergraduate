// ==================== 战绩管理模块 ====================

class StatsManager {
    constructor() {
        this.stats = null
        this.gamesHistory = []
    }

    // 获取用户统计数据
    async getStats() {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/stats`, {
                headers: window.authManager.getAuthHeader()
            })

            const data = await response.json()
            if (data.success) {
                this.stats = data.stats
            }
            return data
        } catch (error) {
            console.error('获取统计数据失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 获取游戏记录
    async getGamesHistory(limit = 20) {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/games/history?limit=${limit}`, {
                headers: window.authManager.getAuthHeader()
            })

            const data = await response.json()
            if (data.success) {
                this.gamesHistory = data.games || []
            }
            return data
        } catch (error) {
            console.error('获取游戏记录失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 计算胜率
    calculateWinRate(stats) {
        if (!stats || stats.total_games === 0) {
            return '0%'
        }

        const winRate = (stats.wins / stats.total_games * 100).toFixed(1)
        return `${winRate}%`
    }

    // 格式化游戏时间
    formatGameTime(timestamp) {
        const date = new Date(timestamp)
        return date.toLocaleString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    // 获取游戏结果文本
    getGameResultText(game, userId) {
        if (game.winner_id === 0) {
            return '平局'
        }

        const isWinner = game.winner_id === userId
        if (game.game_mode === 'ai') {
            return isWinner ? '胜利 (对战AI)' : '失败 (对战AI)'
        }

        const opponentName = game.player1_id === userId ? game.player2_name : game.player1_name
        return isWinner ? `胜利 (对战${opponentName})` : `失败 (对战${opponentName})`
    }
}

// 全局战绩管理器实例
window.statsManager = new StatsManager()