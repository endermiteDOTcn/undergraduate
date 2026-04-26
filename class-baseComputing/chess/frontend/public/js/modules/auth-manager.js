// ==================== 用户认证管理模块 ====================

class AuthManager {
    constructor() {
        this.token = localStorage.getItem('gomoku_token')
        this.userId = localStorage.getItem('gomoku_userId')
        this.username = localStorage.getItem('gomoku_username')
        this.isAuthenticated = !!(this.token && this.userId)
        this.socialSocket = null

        // 如果用户已登录，连接社交WebSocket
        if (this.isAuthenticated) {
            // 延迟连接以确保io库已加载
            setTimeout(() => this.connectSocialSocket(), 1000)
        }

        // 触发UI更新（如果updateUserUI函数已加载）
        if (typeof window !== 'undefined' && typeof window.updateUserUI === 'function') {
            console.log('auth-manager: 触发UI更新')
            setTimeout(() => window.updateUserUI(), 0)
        }
    }

    // 保存认证信息
    saveAuth(token, userId, username) {
        this.token = token
        this.userId = userId
        this.username = username
        this.isAuthenticated = true

        localStorage.setItem('gomoku_token', token)
        localStorage.setItem('gomoku_userId', userId)
        localStorage.setItem('gomoku_username', username)

        // 连接社交WebSocket
        this.connectSocialSocket()

        // 触发UI更新
        if (typeof window !== 'undefined' && typeof window.updateUserUI === 'function') {
            console.log('auth-manager: 登录成功，触发UI更新')
            setTimeout(() => window.updateUserUI(), 0)
        }
    }

    // 清除认证信息
    clearAuth() {
        this.disconnectSocialSocket()
        this.token = null
        this.userId = null
        this.username = null
        this.isAuthenticated = false

        localStorage.removeItem('gomoku_token')
        localStorage.removeItem('gomoku_userId')
        localStorage.removeItem('gomoku_username')

        // 触发UI更新
        if (typeof window !== 'undefined' && typeof window.updateUserUI === 'function') {
            console.log('auth-manager: 清除认证，触发UI更新')
            setTimeout(() => window.updateUserUI(), 0)
        }
    }

    // 获取认证头部
    getAuthHeader() {
        return this.token ? { 'Authorization': `Bearer ${this.token}` } : {}
    }

    // 用户注册
    async register(username, password, email = null) {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...this.getAuthHeader()
                },
                body: JSON.stringify({ username, password, email })
            })

            const data = await response.json()
            return data
        } catch (error) {
            console.error('注册失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 用户登录
    async login(username, password) {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            })

            const data = await response.json()
            if (data.success) {
                this.saveAuth(data.token, data.userId, data.username)
            }
            return data
        } catch (error) {
            console.error('登录失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 获取当前用户信息
    async getCurrentUser() {
        if (!this.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
                headers: this.getAuthHeader()
            })

            const data = await response.json()
            return data
        } catch (error) {
            console.error('获取用户信息失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 显示游戏邀请对话框
    showInviteDialog(inviteId, fromUserId, fromUsername, callback) {
        const dialog = document.createElement('div')
        dialog.className = 'invite-dialog'
        dialog.innerHTML = `
            <div class="invite-content">
                <h3 class="invite-title">好友邀请</h3>
                <p class="invite-desc">收到来自 <strong class="invite-from-user"></strong> 的游戏邀请，是否立即开始对局？</p>
                <div class="invite-actions">
                    <button class="invite-action-btn accept" data-action="accept" type="button">接受</button>
                    <button class="invite-action-btn reject" data-action="reject" type="button">拒绝</button>
                </div>
            </div>
        `

        document.body.appendChild(dialog)

        const fromUserEl = dialog.querySelector('.invite-from-user')
        if (fromUserEl) {
            fromUserEl.textContent = fromUsername
        }

        const acceptButton = dialog.querySelector('[data-action="accept"]')
        const rejectButton = dialog.querySelector('[data-action="reject"]')

        acceptButton?.addEventListener('click', () => {
            document.body.removeChild(dialog)
            callback(true)
        })

        rejectButton?.addEventListener('click', () => {
            document.body.removeChild(dialog)
            callback(false)
        })

        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) {
                document.body.removeChild(dialog)
                callback(false)
            }
        })
    }

    // 连接社交WebSocket
    connectSocialSocket() {
        // 确保token存在且io库已加载
        if (!this.token) {
            console.warn('connectSocialSocket: token不存在')
            return
        }
        if (typeof io === 'undefined') {
            console.warn('connectSocialSocket: io库未加载，1秒后重试')
            setTimeout(() => this.connectSocialSocket(), 1000)
            return
        }

        // 如果已有连接，先断开
        if (this.socialSocket) {
            console.log('connectSocialSocket: 断开现有连接')
            this.socialSocket.disconnect()
            this.socialSocket = null
        }

        console.log('connectSocialSocket: 创建新连接，WS_BASE_URL=', WS_BASE_URL)
        // 创建新的WebSocket连接（不加入任何房间）
        this.socialSocket = io(WS_BASE_URL, {
            path: "/socket.io/",
            transports: ["websocket", "polling"]
        })

        this.socialSocket.on('connect', () => {
            console.log('社交WebSocket连接成功:', this.socialSocket.id)
            // 发送认证
            console.log('发送认证token:', this.token.substring(0, 10) + '...')
            this.socialSocket.emit('authenticate', { token: this.token })
        })

        this.socialSocket.on('authenticated', (data) => {
            console.log('社交WebSocket认证成功:', data)
        })

        this.socialSocket.on('auth_error', (data) => {
            console.error('社交WebSocket认证失败:', data)
        })

        this.socialSocket.on('friend_status', (data) => {
            console.log('好友状态更新:', data)
            // 转发到全局事件总线或直接更新UI
            if (window.profileManager?.modal?.classList.contains('active')) {
                window.friendsManager.getFriends().then(result => {
                    if (result.success) {
                        window.profileManager.updateFriendsList(result.friends)
                    }
                })
            }
        })

        this.socialSocket.on('game_invite', (data) => {
            console.log('收到游戏邀请:', data)
            const { inviteId, fromUserId, fromUsername } = data
            const displayName = fromUsername || `用户${fromUserId}`
            console.log(`显示邀请对话框: 来自 ${displayName} 的游戏邀请`)

            this.showInviteDialog(inviteId, fromUserId, displayName, (accepted) => {
                if (accepted) {
                    console.log('用户接受邀请')
                    this.socialSocket.emit('respond_invite', { inviteId, fromUserId, accept: true })
                } else {
                    console.log('用户拒绝邀请')
                    this.socialSocket.emit('respond_invite', { inviteId, fromUserId, accept: false })
                }
            })
        })

        this.socialSocket.on('invite_sent', (data) => {
            console.log('邀请已发送:', data)
            const { toUserId, toUsername } = data
            const displayName = toUsername || `用户${toUserId}`
            const message = `游戏邀请已发送给 ${displayName}，等待对方接受...`
            if (typeof showMessage === 'function') {
                showMessage(message, 'info')
            } else {
                alert(message)
            }
        })

        this.socialSocket.on('invite_accepted', (data) => {
            console.log('邀请被接受:', data)
            // 通知主游戏逻辑处理
            window.dispatchEvent(new CustomEvent('social_invite_accepted', { detail: data }))
        })

        this.socialSocket.on('invite_rejected', (data) => {
            console.log('邀请被拒绝:', data)
            const message = '对方拒绝了游戏邀请'
            if (typeof showMessage === 'function') {
                showMessage(message, 'error')
            } else {
                alert(message)
            }
        })
    }

    // 断开社交WebSocket
    disconnectSocialSocket() {
        if (this.socialSocket) {
            this.socialSocket.disconnect()
            this.socialSocket = null
        }
    }

    // 用户登出
    logout() {
        this.disconnectSocialSocket()
        this.clearAuth()
        // 重载页面以更新UI
        window.location.reload()
    }
}

// 全局认证管理器实例
window.authManager = new AuthManager()
