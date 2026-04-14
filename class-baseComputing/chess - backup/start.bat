@echo off
chcp 65001 > nul
echo ==========================================
echo 五子棋游戏系统 v1.0.5
echo ==========================================

echo 正在编译仓颉游戏引擎...
cd backend\cangjie-engine
cjpm build
if %errorlevel% neq 0 (
    echo 错误: 仓颉编译失败
    pause
    exit /b 1
)
cd ..\..

echo 正在安装后端依赖...
cd backend
if not exist node_modules (
    npm install
)
cd ..

echo 正在安装前端依赖...
cd frontend
if not exist node_modules (
    npm install
)
cd ..

echo ==========================================
echo 启动服务...
echo ==========================================

echo 启动后端服务 (端口 8647)...
start "Backend" cmd /c "cd backend && node server.js"

timeout /t 2 /nobreak > nul

echo 启动前端服务 (端口 5467)...
start "Frontend" cmd /c "cd frontend && node server.js"

echo ==========================================
echo 服务启动成功！
echo ==========================================
echo 前端地址: http://localhost:5467
echo 后端地址: http://localhost:8647
echo ==========================================

pause
