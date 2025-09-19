#include <conio.h>
#include <stdio.h>
#include <windows.h>

int main(void) {
    int ch;

    while (1) {
        if (_kbhit()) {            // 1. 先检测有无键按下
            ch = _getch();         // 2. 读取按键（不回显）
            printf("Key code: %d\n", ch);

            // 如果是方向键，要再调用一次 _getch() 获取真正值
            if (ch == 0 || ch == 224) {
                ch = _getch();
                printf("Arrow key code: %d\n", ch);
                // 72: 上 80: 下 75: 左 77: 右
            }
        }

        // 3. 模拟游戏刷新逻辑
        printf("Snake moves...\n");

        Sleep(1000); // 延时200毫秒（Game Tick）
    }
}
