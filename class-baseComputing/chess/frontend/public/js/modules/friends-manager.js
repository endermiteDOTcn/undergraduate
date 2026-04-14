// ==================== 好友管理模块 ====================

class FriendsManager {
    constructor() {
        this.friends = []
        this.friendRequests = []
    }

    // 获取好友列表
    async getFriends() {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/friends/list`, {
                headers: window.authManager.getAuthHeader()
            })

            const data = await response.json()
            if (data.success) {
                this.friends = data.friends || []
            }
            return data
        } catch (error) {
            console.error('获取好友列表失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 获取好友请求列表
    async getFriendRequests() {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/friends/requests`, {
                headers: window.authManager.getAuthHeader()
            })

            const data = await response.json()
            if (data.success) {
                this.friendRequests = data.requests || []
            }
            return data
        } catch (error) {
            console.error('获取好友请求失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 发送好友请求
    async sendFriendRequest(toUserId) {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/friends/request`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...window.authManager.getAuthHeader()
                },
                body: JSON.stringify({ toUserId })
            })

            return await response.json()
        } catch (error) {
            console.error('发送好友请求失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 处理好友请求
    async respondToFriendRequest(requestId, accept) {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/friends/respond`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...window.authManager.getAuthHeader()
                },
                body: JSON.stringify({ requestId, accept })
            })

            return await response.json()
        } catch (error) {
            console.error('处理好友请求失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 搜索用户
    async searchUsers(query) {
        if (!window.authManager.isAuthenticated) {
            return { success: false, error: '未登录' }
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/users/search?q=${encodeURIComponent(query)}`, {
                headers: window.authManager.getAuthHeader()
            })

            return await response.json()
        } catch (error) {
            console.error('搜索用户失败:', error)
            return { success: false, error: '网络错误' }
        }
    }

    // 发送游戏邀请（通过WebSocket）
    sendGameInvitation(toUserId) {
        // 使用社交WebSocket发送邀请，不依赖游戏WebSocket
        const socialSocket = window.authManager?.socialSocket
        console.log('sendGameInvitation: socialSocket=', socialSocket)
        if (!socialSocket) {
            console.error('sendGameInvitation: socialSocket不存在')
            return { success: false, error: '社交WebSocket未连接，请刷新页面重试' }
        }
        if (!socialSocket.connected) {
            console.error('sendGameInvitation: socialSocket未连接，状态=', socialSocket.connected)
            return { success: false, error: '社交WebSocket未连接，请刷新页面重试' }
        }

        if (!window.authManager.isAuthenticated) {
            console.error('sendGameInvitation: 用户未登录')
            return { success: false, error: '未登录' }
        }

        console.log('sendGameInvitation: 发送邀请给用户', toUserId)
        socialSocket.emit('invite_friend', { toUserId })
        return { success: true }
    }

    // 处理游戏邀请响应
    respondToGameInvitation(inviteId, fromUserId, accept) {
        // 使用社交WebSocket发送邀请响应
        const socialSocket = window.authManager?.socialSocket
        if (!socialSocket || !socialSocket.connected) {
            return { success: false, error: '社交WebSocket未连接，请刷新页面重试' }
        }

        socialSocket.emit('respond_invite', { inviteId, fromUserId, accept })
        return { success: true }
    }
}

// 全局好友管理器实例
window.friendsManager = new FriendsManager()