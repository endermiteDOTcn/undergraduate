#include <stdio.h>
#include <math.h>
#include <string.h>
#include <time.h>
#include <stdlib.h>/*用于清空控制台*/
#include <windows.h>/*用于sleep*/
#include <conio.h>/*用于非堵塞输入*/
#include <stddef.h>/*用于NULL*/

/*init variable*/
/*mapBoundaryLength是用于数组防止0开头所以加了一 */
#define mapBoundaryLength 31
#define realMapLength 30
int sleepTime;
char map[mapBoundaryLength][mapBoundaryLength];
int index1, index2, snakeLength = 3, snakeL, snakeR, snakeHeading, life[mapBoundaryLength][mapBoundaryLength], messageLoop = 0, messageType, chInput;/*snakeL -> snakeLine; snakeR -> snakeRow*/
char *infoMes = NULL;

/*init function*/
void printf_yellow(const char *s)
{
    printf("\033[0m\033[1;33m%s\033[0m", s);
}
void printf_red(const char *s)
{
    printf("\033[0m\033[1;31m%s\033[0m", s);
}
int randomInit() {
    srand((unsigned)time(NULL));/*用时间进行伪随机数的播种*/
    return rand();
}/*用于返回随机数*/
void randomSet(int LPadding, int RPadding, int todo) {
    /*设置padding以防止蛇身和墙初始化时重叠, 也可以在后续程序中调整生成物的范围*/
    if(todo == 1) {
        /*如果是生成蛇的坐标*/
        int randomNum = randomInit();
        snakeL = (randomNum % (realMapLength - (LPadding * 2)) + LPadding + 1);
        randomNum = randomInit();
        snakeR = (randomNum % (realMapLength - (RPadding * 2)) + RPadding + 1);
        randomNum = randomInit();
        snakeHeading = randomNum % 4 + 1;
    }
    /*如果要加功能就传入其他的todo参数*/
}
void mapInit() {
    /*mapBoundaryInit*/
    /*first and last line*/
    for(index1 = 1; index1 <= realMapLength; index1++) {
        map[1][index1] = '#';
        map[realMapLength][index1] = '#';
    }
    /*other lines*/
    for(index1 = 2; index1 < realMapLength; index1++) {
        map[index1][1] = '#';
        map[index1][realMapLength] = '#';
        for(index2 = 2; index2 < realMapLength; index2++) {
            map[index1][index2] = ' ';
        }
    }
    /*lifeInit*/
    for(index1 = 1; index1 <= realMapLength; index1++) {
        for(index2 = 1; index2 <= realMapLength; index2++) {
            life[index1][index2] = 0;
        }
    }
    /*sankeInit*/
    randomSet(10, 10, 1);
    life[snakeL][snakeR] = 3;
    if(snakeHeading == 1) {
        /*heading north*/
        life[snakeL + 1][snakeR] = 2;
        life[snakeL + 2][snakeR] = 1;
    } else if(snakeHeading == 2) {
        /*heading east*/
        life[snakeL][snakeR - 1] = 2;
        life[snakeL][snakeR - 2] = 1;
    } else if(snakeHeading == 3) {
        /*heading south*/
        life[snakeL - 1][snakeR] = 2;
        life[snakeL - 2][snakeR] = 1;
    } else {
        /*heading west*/
        life[snakeL][snakeR + 1] = 2;
        life[snakeL][snakeR + 2] = 1;
    }
}


void refresh() {
    system("cls");
    for(index1 = 1; index1 <= realMapLength; index1++) {
        for(index2 = 1; index2 <= realMapLength; index2++) {
            if(life[index1][index2] == 0) {
                printf("%c", map[index1][index2]);
            } else {
                if(index1 == snakeL && index2 == snakeR) {
                    printf_yellow("@");
                } else {
                    printf_red("+");
                }
            }
        }
        printf("\n");
    }
    if(messageLoop != 0) {
        /*如果有消息要展示*/
        printf("\n");
        if(messageType == 1) {
            printf_red(infoMes);
        }
        messageLoop--;
    }
}

void snakeMove() {
    /*先进行生命减一*/
    for(index1 = 1; index1 <= realMapLength; index1++) {
        for(index2 = 1; index2 <= realMapLength; index2++) {
            if(life[index1][index2] != 0)   life[index1][index2]--;
        }
    }
    /*再更改蛇头*/
    if(snakeHeading == 1) {
        snakeL--;
    } else if(snakeHeading == 2) {
        snakeR++;
    } else if(snakeHeading == 3) {
        snakeL++;
    } else {
        snakeR--;
    }
    life[snakeL][snakeR] = snakeLength;
}
int ifDead() {
    /*使用int充当bool, c89无bool*/
    return 1;
}
void snakeCannotTrunAround() {
    messageType = 1;
    messageLoop = 5;
    infoMes = "The snake cannot turn back!";
}
int main()
{
    sleepTime = 1000;/*这里以后可以做难度*/
    mapInit();
    /*debug
    messageType = 1;
    messageLoop = 3;
    infoMes = "DEBUG";*/
    while(1) {
        if (_kbhit()) {            
            chInput = _getch();         
            if (chInput == 0 || chInput == 224) {
                chInput = _getch();
                if(chInput == 72) {
                    if(snakeHeading != 3) snakeHeading = 1;
                    else snakeCannotTrunAround();
                }
                else if(chInput == 77) {
                    if(snakeHeading != 4)   snakeHeading = 2;
                    else snakeCannotTrunAround();
                }
                else if(chInput == 80) {
                    if(snakeHeading != 1)   snakeHeading = 3;
                    else snakeCannotTrunAround();
                }
                else {
                    if(snakeHeading != 2)   snakeHeading = 4;
                    else snakeCannotTrunAround();
                }
            }
            else if(chInput == 'w' || chInput == 'W') {
                if(snakeHeading != 3) snakeHeading = 1;
                else snakeCannotTrunAround();
            }
            else if(chInput == 'd' || chInput == 'D') {
                if(snakeHeading != 4)   snakeHeading = 2;
                else snakeCannotTrunAround();
            }
            else if(chInput == 's' || chInput == 'S') {
                if(snakeHeading != 1)   snakeHeading = 3;
                else snakeCannotTrunAround();
            }
            else if(chInput == 'a' || chInput == 'A') {
                if(snakeHeading != 2)   snakeHeading = 4;
                else snakeCannotTrunAround();
            }
            else {
                messageType = 1;
                messageLoop = 5;
                infoMes = "Please enter Arrow Key or WASD!";
            }
        }
        snakeMove();
        refresh();
        Sleep(sleepTime);
        if(ifDead() == 1) {
            continue;
        }
        system("pause");
        return 0;
    }
}