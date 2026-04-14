#!/bin/bash

echo "=========================================="
echo "五子棋游戏系统 v1.0.5"
echo "=========================================="

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "错误: 未安装 Node.js"
    exit 1
fi

# 检查仓颉编译器
if ! command -v cjpm &> /dev/null; then
    echo "错误: 未安装仓颉编译器"
    exit 1
fi

# 编译仓颉引擎
echo "正在编译仓颉游戏引擎..."
cd backend/cangjie-engine
cjpm build
if [ $? -ne 0 ]; then
    echo "错误: 仓颉编译失败"
    exit 1
fi
cd ../..

# 安装前端依赖
echo "正在安装前端依赖..."
cd frontend
if [ ! -d "node_modules" ]; then
    npm install
fi
cd ..

# 安装后端依赖
echo "正在安装后端依赖..."
cd backend
if [ ! -d "node_modules" ]; then
    npm install
fi
cd ..

echo "=========================================="
echo "启动服务..."
echo "=========================================="

# 启动后端
echo "启动后端服务 (端口 8647)..."
cd backend
node server.js &
BACKEND_PID=$!
cd ..

# 等待后端启动
sleep 2

# 启动前端
echo "启动前端服务 (端口 5467)..."
cd frontend
node server.js &
FRONTEND_PID=$!
cd ..

echo "=========================================="
echo "服务启动成功！"
echo "=========================================="
echo "前端地址: http://localhost:5467"
echo "后端地址: http://localhost:8647"
echo ""
echo "按 Ctrl+C 停止服务"
echo "=========================================="

# 等待用户中断
trap "kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
