cmake_minimum_required(VERSION 3.10)

project(KunPengDev C)

set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} -O2 -march=armv8-a+simd")

include_directories(/usr/local/kml/include)

link_directories(/usr/local/kml/lib/noarch)

add_executable(KunPengDev KunPengDev.c)

target_link_libraries(KunPengDev km m)
