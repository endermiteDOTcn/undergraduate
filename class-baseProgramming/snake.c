/*
亮点：很多同学的代码在短时快速输入输入会堆积，而我们采取随时覆盖避免。
我们使用文件保存了排行榜和难度设置
*/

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
#define menuWidth 42
#define mapLengthSq 900
int sleepTime;
char map[mapBoundaryLength][mapBoundaryLength];
int index1, index2, snakeLength, snakeL, snakeC, snakeHeading, life[mapBoundaryLength][mapBoundaryLength], messageLoop, messageType, chInput, isDead, freeCellCount, foodL, foodC, freeIndex[mapBoundaryLength][mapBoundaryLength], isEatingFood, gameScore, rewardL, rewardC, isRewardExisting, rewardLife;/*snakeL -> snakeLine; snakeC -> snakeColumn;etc.;*/
time_t rewardTime;
char *infoMes = NULL;
struct freeCellStruct {
    int L;
    int C;
} freeCell[mapLengthSq];


/*init function*/

void printf_yellow(const char *s) {
    printf("\033[0m\033[1;33m%s\033[0m", s);
}
void printf_red(const char *s) {
    printf("\033[0m\033[1;31m%s\033[0m", s);
}
void printf_food(const char *s) {
    printf("\033[0m\033[1;35;42m%s\033[0m", s);
}
void printf_green(const char *s) {
    printf("\033[0m\033[1;32m%s\033[0m", s);
}
void printf_reward() {
    if(rewardLife == -1) {
        rewardTime = time(NULL);
    }
    time_t timeCache = time(NULL);
    rewardLife = (int)(8 - (timeCache - rewardTime));
    printf("\033[0m\033[1;33;41m%d\033[0m", rewardLife); 
    if(rewardLife == 0) {
        isRewardExisting = 0;
        rewardLife = -1;
    }
}
void gotoxy(int x, int y) {
    COORD pos;
    pos.X = x;
    pos.Y = y;
    SetConsoleCursorPosition(GetStdHandle(STD_OUTPUT_HANDLE), pos);
}

void HideCursor() 
{
	CONSOLE_CURSOR_INFO cursor_info = {1, 0};  /* 第二个值为0表示隐藏光标*/
	SetConsoleCursorInfo(GetStdHandle(STD_OUTPUT_HANDLE), &cursor_info);
}

int randomInit() {
    return rand();
}/*用于返回随机数*/
void randomSet(int LPadding, int CPadding, int todo) {
    /*设置padding以防止蛇身和墙初始化时重叠, 也可以在后续程序中调整生成物的范围*/
    if(todo == 1) {
        /*如果是生成蛇的坐标*/
        int randomNum = randomInit();
        snakeL = (randomNum % (realMapLength - (LPadding * 2)) + LPadding + 1);
        randomNum = randomInit();
        snakeC = (randomNum % (realMapLength - (CPadding * 2)) + CPadding + 1);
        randomNum = randomInit();
        snakeHeading = randomNum % 4 + 1;
    } 
    /*如果要加功能就传入其他的todo参数*/
}
void foodGenerate();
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
    life[snakeL][snakeC] = 3;
    if(snakeHeading == 1) {
        /*heading north*/
        life[snakeL + 1][snakeC] = 2;
        life[snakeL + 2][snakeC] = 1;
    } else if(snakeHeading == 2) {
        /*heading east*/
        life[snakeL][snakeC - 1] = 2;
        life[snakeL][snakeC - 2] = 1;
    } else if(snakeHeading == 3) {
        /*heading south*/
        life[snakeL - 1][snakeC] = 2;
        life[snakeL - 2][snakeC] = 1;
    } else {
        /*heading west*/
        life[snakeL][snakeC + 1] = 2;
        life[snakeL][snakeC + 2] = 1;
    }
    /*freeCell init*/
    for(index1 = 2; index1 < realMapLength; index1++) {
        for(index2 = 2; index2 < realMapLength; index2++) {
            if(life[index1][index2] != 0)   continue;
            freeCellCount++;
            freeCell[freeCellCount].L = index1;
            freeCell[freeCellCount].C = index2;
            freeIndex[index1][index2] = freeCellCount;
        }
    }
    foodGenerate();
}
void foodGenerate() {
    int randNumCache = randomInit();
    int foodNum = (randNumCache % freeCellCount) + 1;
    foodL = freeCell[foodNum].L;
    foodC = freeCell[foodNum].C;
    freeCell[foodNum].L = freeCell[freeCellCount].L;
    freeCell[foodNum].C = freeCell[freeCellCount].C;
    freeCellCount--;
}
void rewardGenerate() {
    isRewardExisting = 1;
    int randNumCache = randomInit();
    int rewardNum = (randNumCache % freeCellCount) + 1;
    rewardL = freeCell[rewardNum].L;
    rewardC = freeCell[rewardNum].C;
    freeCell[rewardNum].L = freeCell[freeCellCount].L;
    freeCell[rewardNum].C = freeCell[freeCellCount].C;
    freeCellCount--;
}
void eatFood() {
    snakeLength++;
    isEatingFood = 1;
    gameScore++;
    if(gameScore % 8 == 0 && isRewardExisting == 0) {
        rewardGenerate();
    }
    foodGenerate();
}
void eatReward() {
    isRewardExisting = 0;
    gameScore += (rewardLife * 3) + 1;
    rewardLife = -1;
    freeCellCount++;
}
void refresh() {
    gotoxy(0, 0);
    for(index1 = 1; index1 <= realMapLength; index1++) {
        for(index2 = 1; index2 <= realMapLength; index2++) {
            if(life[index1][index2] == 0) {
                if(index1 == foodL && index2 == foodC) {
                    printf_food("O");
                    continue;
                } else if(index1 == rewardL && index2 == rewardC && isRewardExisting == 1) {
                    printf_reward();
                    continue;
                }
                printf("%c", map[index1][index2]);
            } else {
                if(index1 == snakeL && index2 == snakeC) {
                    printf_yellow("@");
                } else {
                    printf_red("+");
                }
            }
        }
        printf("\n");
    }
    printf("\n");
    printf_yellow("Game Score:");
    printf("\033[0m\033[1;33m%d\033[0m", gameScore);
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
    /*循环中顺带确定蛇尾位置*/
    int tailL, tailC;
    if(!isEatingFood) {
        for(index1 = 1; index1 <= realMapLength; index1++) {
            for(index2 = 1; index2 <= realMapLength; index2++) {
                if(life[index1][index2] == 1)   {tailL = index1; tailC = index2;}
                if(life[index1][index2] != 0)   life[index1][index2]--;
            }
        }
    }
    /*再更改蛇头*/
    if(snakeHeading == 1) {
        snakeL--;
    } else if(snakeHeading == 2) {
        snakeC++;
    } else if(snakeHeading == 3) {
        snakeL++;
    } else {
        snakeC--;
    }
    if(!isEatingFood) {
        freeIndex[tailL][tailC] = freeIndex[snakeL][snakeC];
        freeCell[freeIndex[tailL][tailC]].L = tailL;
        freeCell[freeIndex[tailL][tailC]].C = tailC;/*实现动态数组 */
    }
    isEatingFood = 0;
    if(life[snakeL][snakeC] != 0 || map[snakeL][snakeC] == '#') isDead = 1;
    life[snakeL][snakeC] = snakeLength;
    if(snakeL == foodL && snakeC == foodC) {
        eatFood();
    } else if(snakeL ==  rewardL && snakeC == rewardC) {
        eatReward();
    }
}
void snakeCannotTrunAround() {
    messageType = 1;
    messageLoop = 5;
    infoMes = "The snake cannot turn back!";
}
int menuHover;/*当前选取的*/
int menuNum;/*menu数量，开始游戏，菜单（目前就难度），排行榜， 退出*/
int menuInput;
void menuInit() {
    gotoxy(0,0);
    for(index1 = 1; index1 <= menuWidth; index1++) printf("#");
    printf("\n");
    for(index1 = 1; index1 <= 6; index1++) {
        printf("#");
        for(index2 = 2; index2 < menuWidth; index2++)   printf(" ");
        printf("#\n");
    }
    printf("#\033[0m\033[1;33m ____    _   _      _      _  __  _____ \033[0m#\n");
    printf("#\033[0m\033[1;33m/ ___|  | \\ | |    / \\    | |/ / | ____|\033[0m#\n");
    printf("#\033[0m\033[1;33m\\___ \\  |  \\| |   / _ \\   | ' /  |  _|  \033[0m#\n");
    printf("#\033[0m\033[1;33m ___) | | |\\  |  / ___ \\  | . \\  | |___ \033[0m#\n");
    printf("#\033[0m\033[1;33m|____/  |_| \\_| /_/   \\_\\ |_|\\_\\ |_____|\033[0m#\n");
    for(index1 = 1; index1 <= 3; index1++) {
        printf("#");
        for(index2 = 2; index2 < menuWidth; index2++)   printf(" ");
        printf("#\n");
    }
    printf("#                 ");
    if(menuHover == 1) printf_green("Start");
    else printf("Start");
    printf("                  #\n");
    printf("#                ");
    if(menuHover == 2) printf_green("Settings");
    else printf("Settings");
    printf("                #\n");
    printf("#             ");
    if(menuHover == 3) printf_green("Highest Scores");
    else printf("Highest Scores");
    printf("             #\n");
    printf("#                  ");
    if(menuHover == 4) printf_green("Exit");
    else printf("Exit");
    printf("                  #\n");
    for(index1 = 1; index1 <= 6; index1++) {
        printf("#");
        for(index2 = 2; index2 < menuWidth; index2++) {
            printf(" ");
        }
        printf("#\n");
    }
    for(index1 = 1; index1 <= menuWidth; index1++) {
        printf("#");
    }
    printf_yellow("\nUse Arrow Key to select.");

}
struct SettingsStruct {
    int difficulty;
    int bestScores[11];
}settings;
void settingFileWrite() {
    FILE *file;
    file = fopen("settings.txt", "w");
    if(file == NULL) {
        fclose(file);
        printf_red("\nFail to write setting file! The game will exit at next step!\n");
        system("pause");
        system("exit()");
    }
    fputs("", file); /*clear file*/
    fprintf(file, "%d", settings.difficulty);
    for(index1 = 1; index1 <= 10; index1++) {
        if(settings.bestScores[index1] >= 100) fprintf(file, "%d", settings.bestScores[index1]);
        else if(settings.bestScores[index1] >= 10)  fprintf(file, "0%d", settings.bestScores[index1]);
        else fprintf(file, "00%d", settings.bestScores[index1]);
    }
    fclose(file);
}
void settingFileOpen() {
    FILE *file;
    file = fopen("settings.txt", "r");
    if(file == NULL) {
        /*fail to open file*/
        fclose(file);
        settings.difficulty = 5;
        for(index1 = 1; index1 <= 10; index1++) {
            settings.bestScores[index1] = 0;
        }
        settingFileWrite();
        return;
    }
    settings.difficulty = fgetc(file) - '0';
    int numCache1, numCache2, numCache3;
    for(index1 = 1; index1 <= 10; index1++) {
        numCache1 = fgetc(file) - '0';
        numCache2 = fgetc(file) - '0';
        numCache3 = fgetc(file) - '0';
        settings.bestScores[index1] = numCache1 * 100 + numCache2 * 10 + numCache3;
    }
    fclose(file);
}
void rankUpdate(int rankIndex, int rank) {
    int rankNext = settings.bestScores[rankIndex];
    settings.bestScores[rankIndex] = rank;
    if(rankIndex != 10) {
        rankUpdate(rankIndex + 1, rankNext);
    }
}
void varietyInit(){
    snakeLength = 3;
    messageLoop = 0;
    isDead = 0;
    freeCellCount = 0;
    isEatingFood = 0;
    gameScore = 0;
    menuHover = 1;/*当前选取的*/
    menuNum = 4;/*menu数量，开始游戏，菜单（目前就难度），排行榜， 退出*/
    menuInput = 0;
    isRewardExisting = 0;
    rewardLife = -1;
}
void mainBody() {
    varietyInit();
    /*sleepTime = 300;这里以后可以做难度*/
    int sleepTimeInput;
    menuInit();
    /*read seetings*/
    settingFileOpen();
    while(1) {
        if(menuInput == 1) {
            /*game start*/
            break;
        } else if(menuInput == 2) {
            system("cls");
            printf("Please input difficulty: 1 to 9\n\033[0m\033[1;32mcurrent difficulty: %d\033[0m\n", settings.difficulty);
            scanf("%d", &settings.difficulty);
            settingFileWrite();
            menuInput = 0;
            system("cls");
            menuInit();
        } else if(menuInput == 3) {
            system("cls");
            for(index1 = 1; index1 <= 10; index1++) {
                printf("#%d: %d;\n", index1, settings.bestScores[index1]);
            }
            menuInput = 0;
            system("pause");
            system("cls");
            menuInit();
        } else if(menuInput == 4) {
            exit(0);
        }
        if(_kbhit) {/*emmm我在交作业后才发现这个有bug。。。但是这个if一直是true，会堵塞到_getch()，代码还能跑。。。*/
            chInput = _getch();
            if(chInput == 0 || chInput == 224) {
                chInput = _getch();
                if(chInput == 72) {
                    if(menuHover == 1) continue;
                    menuHover--;
                    menuInit();
                } else if(chInput == 80) {
                    if(menuHover == menuNum) continue;
                    menuHover++;
                    menuInit();
                } else {
                    printf_red("\nUSE UP Arrow Key or DOWN Arrow Key to select");
                }
            } else if(chInput == 13) {
                menuInput = menuHover;
                continue;
            } else {
                printf_red("\nUSE Arrow Key to select, use ENTER to continue");
            }
        }
    }
    sleepTime = (9 - settings.difficulty) * 100 + 50;
    system("cls");
    printf("Guides:\nUse SPACE to pause(also can be used to refresh terminal)\nUse Arrow Key or WASD to change heading\n\033[0m\033[1;33mNote:every time the score reaches the multiplies of 8, there will be a reward!\033[0m\n");
    srand((unsigned)time(NULL));/*用时间进行伪随机数的播种*/
    system("pause");
    system("cls");
    mapInit();
    int inputCheck = 0;
    while(1) {
        inputCheck = 0;
        while(_kbhit()) {            
            chInput = _getch();
            if(chInput == ' ') {
                printf_yellow("\nPAUSED, type SPACE to continue.");
                while(1) {
                    chInput = _getch();
                    if(chInput == ' ')  break;
                }
                if(rewardLife != -1) {
                    time_t timeCache = time(NULL);
                    rewardTime = timeCache - (8 - rewardLife);
                }
                system("cls");
                continue;
            }
            inputCheck = 1;
            if(chInput == 0 || chInput == 224) chInput = _getch();
        }
        if(inputCheck){
            if(chInput == 72 || chInput == 'w' || chInput == 'W') {
                if(snakeHeading != 3) snakeHeading = 1;
                else snakeCannotTrunAround();
            }
            else if(chInput == 77 || chInput == 'd' || chInput == 'D') {
                if(snakeHeading != 4)   snakeHeading = 2;
                else snakeCannotTrunAround();
            }
            else if(chInput == 80 || chInput == 's' || chInput == 'S') {
                if(snakeHeading != 1)   snakeHeading = 3;
                else snakeCannotTrunAround();
            }
            else if(chInput == 75 || chInput == 'a' || chInput == 'A') {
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
        if(!isDead) {
            continue;
        }
        /*bestScores*/
        int rankNow = 0;
        for(index1 = 1; index1 <= 10; index1++) {
            if(gameScore > settings.bestScores[index1]){
                rankNow = index1;
                break;
            }
        }
        if(rankNow != 0) rankUpdate(rankNow, gameScore);
        settingFileWrite();
        printf("\n");
        printf_yellow("You Are DEAD!");
        system("pause");
        return;
    }
}
void main()
{
    HideCursor();
    while(1) {
        system("cls");
        mainBody();
    }
}