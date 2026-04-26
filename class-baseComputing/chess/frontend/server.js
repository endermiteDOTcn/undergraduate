// ==================== 全局配置 ====================
// 生产环境直接修改这里
const API_BASE_URL = "https://api-chess.endermite.cn"
const WS_BASE_URL = "https://api-chess.endermite.cn"

const express = require('express')
const path = require('path')
const app = express()

app.use(express.static(path.join(__dirname, 'public')))

// 配置注入给前端
app.get('/config.js', (req, res) => {
    res.type('application/javascript')
    res.send(`const API_BASE_URL = "${API_BASE_URL}";\nconst WS_BASE_URL = "${WS_BASE_URL}";`)
})

const PORT = 5467
app.listen(PORT, () => {
    console.log(`前端服务: localhosts:5467`)
})
