cmake_minimum_required(VERSION 3.10)

# 项目名
project(KunPengDev C)

# 设置编译选项
set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} -O2 -march=armv8-a+simd")

# 包含头文件路径
include_directories(/usr/local/kml/include)

# 链接库路径
link_directories(/usr/local/kml/lib/noarch)

# 生成可执行文件
add_executable(KunPengDev KunPengDev.c)

# 链接库
target_link_libraries(KunPengDev km m)
