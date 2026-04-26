// ==================== 个人主页管理模块 ====================

class ProfileManager {
    constructor() {
        this.modal = document.getElementById('profileModal')
        this.loadingOverlay = document.getElementById('profileLoadingOverlay')
        this.initEventListeners()
    }

    // 初始化事件监听
    initEventListeners() {
        // 关闭按钮
        document.getElementById('closeProfile')?.addEventListener('click', () => {
            this.hide()
        })

        // 刷新数据按钮
        document.getElementById('refreshStats')?.addEventListener('click', () => {
            this.reloadUserData()
        })

        // 选项卡切换
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.switchTab(btn.dataset.tab)
            })
        })

        // 搜索用户按钮
        document.getElementById('searchUserBtn')?.addEventListener('click', () => {
            this.searchUsers()
        })

        // 搜索输入框回车
        document.getElementById('searchUserInput')?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchUsers()
            }
        })
    }

    // 显示个人主页
    async show() {
        if (!window.authManager.isAuthenticated) {
            if (typeof showMessage === 'function') {
                showMessage('请先登录', 'error')
            } else {
                alert('请先登录')
            }
            return
        }

        this.modal.classList.add('active')
        await this.reloadUserData()
    }

    // 隐藏个人主页
    hide() {
        this.setLoadingState(false)
        this.modal.classList.remove('active')
    }

    // 带loading状态的统一刷新入口
    async reloadUserData() {
        if (!window.authManager.isAuthenticated) return

        this.setLoadingState(true)
        try {
            await this.loadUserData()
        } finally {
            this.setLoadingState(false)
        }
    }

    // 控制个人主页loading状态
    setLoadingState(isLoading) {
        this.modal?.classList.toggle('loading', isLoading)

        if (this.loadingOverlay) {
            this.loadingOverlay.classList.toggle('active', isLoading)
            this.loadingOverlay.setAttribute('aria-hidden', isLoading ? 'false' : 'true')
        }

        const refreshBtn = document.getElementById('refreshStats')
        if (refreshBtn) {
            refreshBtn.disabled = isLoading
        }
    }

    // 加载用户数据
    async loadUserData() {
        if (!window.authManager.isAuthenticated) return

        // 先显示骨架文案，让用户知道在加载
        document.getElementById('profileUsername').textContent = window.authManager.username || '加载中...'
        document.getElementById('friendsList').innerHTML = '<div class="text-center">加载中...</div>'
        document.getElementById('friendRequestsList').innerHTML = '<div class="text-center">加载中...</div>'
        document.getElementById('gamesHistory').innerHTML = '<div class="text-center">加载中...</div>'

        const [statsResult, friendsResult, requestsResult, gamesResult] = await Promise.all([
            window.statsManager.getStats(),
            window.friendsManager.getFriends(),
            window.friendsManager.getFriendRequests(),
            window.statsManager.getGamesHistory()
        ])

        if (statsResult.success) {
            this.updateStats(statsResult.stats)
        }
        if (friendsResult.success) {
            this.updateFriendsList(friendsResult.friends)
        } else {
            this.updateFriendsList([])
        }
        if (requestsResult.success) {
            this.updateFriendRequests(requestsResult.requests)
        } else {
            this.updateFriendRequests([])
        }
        if (gamesResult.success) {
            this.updateGamesHistory(gamesResult.games)
        } else {
            this.updateGamesHistory([])
        }

        if (!statsResult.success && !friendsResult.success && !requestsResult.success && !gamesResult.success) {
            if (typeof showMessage === 'function') {
                showMessage('个人数据加载失败，请稍后重试', 'error')
            }
        }
    }

    // 更新统计数据
    updateStats(stats) {
        document.getElementById('totalGames').textContent = stats.total_games || 0
        document.getElementById('winRate').textContent = window.statsManager.calculateWinRate(stats)
        document.getElementById('eloRating').textContent = stats.rating || 1000
    }

    // 更新好友列表
    updateFriendsList(friends) {
        const friendsList = document.getElementById('friendsList')
        if (!friendsList) return

        if (friends.length === 0) {
            friendsList.innerHTML = '<div class="text-center">暂无好友</div>'
            return
        }

        const html = friends.map(friend => `
            <div class="friend-item">
                <div>
                    <span class="online-status ${friend.online ? 'online' : 'offline'}"></span>
                    <span class="friend-name">${friend.username}</span>
                    ${friend.last_login ? `<span class="last-login">最后登录: ${new Date(friend.last_login).toLocaleDateString()}</span>` : ''}
                </div>
                <div>
                    <button class="invite-btn" data-user-id="${friend.id}"
                            ${friend.online ? '' : 'disabled'}
                            title="${friend.online ? '邀请对战' : '好友不在线'}">
                        邀请对战
                    </button>
                </div>
            </div>
        `).join('')

        friendsList.innerHTML = html

        // 绑定邀请按钮事件
        friendsList.querySelectorAll('.invite-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = e.target.dataset.userId
                this.sendGameInvitation(userId)
            })
        })
    }

    // 更新好友请求
    updateFriendRequests(requests) {
        const requestsList = document.getElementById('friendRequestsList')
        if (!requestsList) return

        if (requests.length === 0) {
            requestsList.innerHTML = '<div class="text-center">暂无好友请求</div>'
            return
        }

        const html = requests.map(request => `
            <div class="request-item">
                <div>
                    <span class="from-user">${request.from_username}</span>
                    <span class="request-time">${new Date(request.created_at).toLocaleDateString()}</span>
                </div>
                <div class="request-actions">
                    <button class="accept-btn" data-request-id="${request.id}">同意</button>
                    <button class="reject-btn" data-request-id="${request.id}">拒绝</button>
                </div>
            </div>
        `).join('')

        requestsList.innerHTML = html

        // 绑定同意/拒绝按钮事件
        requestsList.querySelectorAll('.accept-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const requestId = e.target.dataset.requestId
                this.respondToFriendRequest(requestId, true)
            })
        })

        requestsList.querySelectorAll('.reject-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const requestId = e.target.dataset.requestId
                this.respondToFriendRequest(requestId, false)
            })
        })
    }

    // 更新游戏记录
    updateGamesHistory(games) {
        const gamesHistory = document.getElementById('gamesHistory')
        if (!gamesHistory) return

        if (games.length === 0) {
            gamesHistory.innerHTML = '<div class="text-center">暂无游戏记录</div>'
            return
        }

        const html = games.map(game => `
            <div class="game-item">
                <div>
                    <div class="game-result">${window.statsManager.getGameResultText(game, window.authManager.userId)}</div>
                    <div class="game-time">${window.statsManager.formatGameTime(game.created_at)}</div>
                    <div class="game-mode">${game.game_mode === 'ai' ? '人机对战' : '联机对战'}</div>
                </div>
                <div>
                    ${game.difficulty ? `<span class="difficulty">难度: ${game.difficulty}</span>` : ''}
                </div>
            </div>
        `).join('')

        gamesHistory.innerHTML = html
    }

    // 搜索用户
    async searchUsers() {
        const input = document.getElementById('searchUserInput')
        const query = input.value.trim()

        if (query.length < 2) {
            if (typeof showMessage === 'function') {
                showMessage('搜索关键词至少2个字符', 'error')
            } else {
                alert('搜索关键词至少2个字符')
            }
            return
        }

        const resultsDiv = document.getElementById('searchResults')
        resultsDiv.innerHTML = '<div class="text-center">搜索中...</div>'

        const result = await window.friendsManager.searchUsers(query)
        if (!result.success) {
            resultsDiv.innerHTML = `<div class="text-center">搜索失败: ${result.error}</div>`
            return
        }

        if (result.users.length === 0) {
            resultsDiv.innerHTML = '<div class="text-center">未找到相关用户</div>'
            return
        }

        const html = result.users.map(user => `
            <div class="search-item">
                <div>
                    <span class="user-name">${user.username}</span>
                    ${user.email ? `<span class="user-email">${user.email}</span>` : ''}
                </div>
                <div>
                    <button class="add-friend-btn" data-user-id="${user.id}">添加好友</button>
                </div>
            </div>
        `).join('')

        resultsDiv.innerHTML = html

        // 绑定添加好友按钮事件
        resultsDiv.querySelectorAll('.add-friend-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = e.target.dataset.userId
                this.sendFriendRequest(userId)
            })
        })
    }

    // 发送好友请求
    async sendFriendRequest(toUserId) {
        const result = await window.friendsManager.sendFriendRequest(toUserId)
        if (result.success) {
            if (typeof showMessage === 'function') {
                showMessage('好友请求已发送', 'success')
            } else {
                alert('好友请求已发送')
            }
            this.searchUsers() // 刷新搜索结果
        } else {
            if (typeof showMessage === 'function') {
                showMessage(`发送失败: ${result.error}`, 'error')
            } else {
                alert(`发送失败: ${result.error}`)
            }
        }
    }

    // 处理好友请求
    async respondToFriendRequest(requestId, accept) {
        const result = await window.friendsManager.respondToFriendRequest(requestId, accept)
        if (result.success) {
            if (typeof showMessage === 'function') {
                showMessage(`已${accept ? '同意' : '拒绝'}好友请求`, 'success')
            } else {
                alert(`已${accept ? '同意' : '拒绝'}好友请求`)
            }
            this.reloadUserData() // 刷新数据
        } else {
            if (typeof showMessage === 'function') {
                showMessage(`处理失败: ${result.error}`, 'error')
            } else {
                alert(`处理失败: ${result.error}`)
            }
        }
    }

    // 发送游戏邀请
    sendGameInvitation(toUserId) {
        const result = window.friendsManager.sendGameInvitation(toUserId)
        if (!result.success) {
            if (typeof showMessage === 'function') {
                showMessage(`邀请失败: ${result.error}`, 'error')
            } else {
                alert(`邀请失败: ${result.error}`)
            }
        } else {
            if (typeof showMessage === 'function') {
                showMessage('游戏邀请已发送，等待对方接受...', 'info')
            } else {
                alert('游戏邀请已发送，等待对方接受...')
            }
        }
    }

    // 切换选项卡
    switchTab(tabName) {
        // 更新活动按钮
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName)
        })

        // 显示对应内容
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.classList.toggle('active', pane.id === `${tabName}Tab`)
        })
    }
}

// 全局个人主页管理器实例
window.profileManager = new ProfileManager()
