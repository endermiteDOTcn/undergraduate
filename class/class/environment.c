/*
TODO:
已实现创新: 文件加密, 使用Win32 api实现了数据库导入和数据库另存为......
*/

/* 我们使用#if和#endif来进行调试
 * 这样我们就能避免debug语句进入生产环境
 * 这是一个很好的习惯
 */
#define _Decode_DEBUG 0
#define _Print_DEBUG 0
#define _Sort_DEBUG 0
#define _Inner_Sort_DEBUG 0
#define _Prediction_DEBUG 0
#define _Prediction_DEBUG_Detailed 0

#include <stdio.h>
#include <math.h>
#include <string.h>
#include <time.h>
#include <stdlib.h>/*用于清空控制台*/
#include <windows.h>/*用于sleep*/
#include <conio.h>/*用于非堵塞输入*/
#include <stddef.h>/*用于NULL*/
#include <commdlg.h>/*windows选择文件库*/
#include <stdbool.h>
/* 按键常量 */
#define KEY_UP 72
#define KEY_DOWN 80
#define KEY_LEFT 75
#define KEY_RIGHT 77
#define KEY_ENTER 13
#define KEY_ESC 27
#define primaryToken "XJTUILOVEYOU"
/* 窗口常量 */
const int consoleHeight = 30;
const int consoleWidth = 50;
const int loadingRow = 25;
const int menuLineBegin = 10;
const int warningRow = 26;
const char enterKeySplit[] = "\xFF";
const char spaceKeySplit[2] = " ";
/* 上次我们手动写的ascii图画左右的空格, 导致实际上我们define了个寂寞, 所以这次我们用gotoxy打印避免手动输入空格 */
/* 变量定义 */
int index1, index2, menuHover, isMenuChosen, menuNum, listLen;
char token[11];
char *data;
/*函数声明*/
void overviewBody();
void dataQueryBody();
void ImportDataBody();
void SaveDataToBody();
void DataPredictionBody();
void settingsBody();
void exitBody();
/* --------------前置函数定义--------------- */
void HideCursor() {
	CONSOLE_CURSOR_INFO cursor_info = {1, 0};  /* 第二个值为0表示隐藏光标*/
	SetConsoleCursorInfo(GetStdHandle(STD_OUTPUT_HANDLE), &cursor_info);
}
void variableInit() {
    menuHover = 1;
    isMenuChosen = 0;
    listLen = 0;
}
void gotoxy(int x, int y) {
    COORD pos;
    pos.X = x;
    pos.Y = y;
    SetConsoleCursorPosition(GetStdHandle(STD_OUTPUT_HANDLE), pos);
}
void printf_yellow(const char *s) {
    printf("\033[0m\033[1;33m%s\033[0m", s);
}
void printf_highlight(const char *s) {
    printf("\033[0m\033[1;31;46m%s\033[0m", s);
}
void printf_green(const char *s) {
    printf("\033[0m\033[1;32m%s\033[0m", s);
}
void printf_red(const char *s) {
    printf("\033[0m\033[1;31m%s\033[0m", s);
}
void centerPrint(int row, const char* s, int color) {
    int stringLength;
    /* 清除此行 */
    gotoxy(1, row);
    for(index1 = 1; index1 <= consoleWidth - 2; index1++) {
        printf(" ");
    }
    stringLength = strlen(s);
    gotoxy((consoleWidth - stringLength - 2) / 2 + 1, row);
    if(color == 1)   printf_green(s);
    else if(color == 2) printf_yellow(s);
    else if(color == 3) printf_red(s);
    else if(color == 4) printf_highlight(s);
    else printf("%s", s);/* 这里通常使用0传参 */
}
void clearRow(int firstRow, int lastRow) {
    int i;
    for(i = firstRow; i <= lastRow; i++) {
        centerPrint(i, "                                        ", 0);
    }
}
void menuClear() {/*消除菜单*/
    clearRow(menuLineBegin, menuNum + menuLineBegin - 1);
}
void sideClear(int firstRow, int lastRow) {
    int i;
    for(i = firstRow; i <= lastRow; i++) {
        gotoxy(consoleWidth, i);
        printf("                                                  ");
    }
}
void sideClearAll() {
    sideClear(0, consoleHeight - 1);
}
void sidePrint(int row, const char* s, int color) {
    int stringLength;
    /* 清除此行 */
    gotoxy(consoleWidth, row);
    for(index1 = 1; index1 <= consoleWidth - 2; index1++) {
        printf(" ");
    }
    stringLength = strlen(s);
    gotoxy(consoleWidth, row);
    if(color == 1)   printf_green(s);
    else if(color == 2) printf_yellow(s);
    else if(color == 3) printf_red(s);
    else if(color == 4) printf_highlight(s);
    else printf("%s", s);/* 这里通常使用0传参 */
}
/*--------------------链表处理------------------------*/
/*相关变量:listLen长度*/
typedef struct elements {
    int id;
    time_t time;
    char location[50];/*应该不会有超过50的地名吧*/
    int temperature;
    int humidity;
    int pollutionKind;/*可在此注释污染物类型*/
    int pollutionDegree;
    struct elements *next;
    struct elements *before;
    struct elements *head;
}elemStruct;
elemStruct *elem;
void elementsInit(elemStruct **head) {
    elemStruct *headNode = malloc(sizeof(elemStruct));
    *head = headNode;
    headNode->next = NULL;
    headNode->before = NULL;
    headNode->head = NULL;
    headNode->id = 0;
}
void updateID(elemStruct **head) {
    /*每次操作完节点都要更新id*/
    int i = 1;
    elemStruct *temp = (*head)->next;
    if(temp == NULL) return;
    do{
        temp->id = i;
        i++;
        temp = temp->next;
    }while(temp != NULL);
}
void insertItem(elemStruct **head, int id, time_t time, char *location, int temperature, int humidity, int pollutionKind, int pollutionDegree, int insertID) {
    int i;
    elemStruct *ptr = (*head)->next;
    elemStruct *node = malloc(sizeof(elemStruct));
    node->id = id;
    node->time = time;
    strcpy(node->location, location);
    node->temperature = temperature;
    node->humidity = humidity;
    node->pollutionKind = pollutionKind;
    node->pollutionDegree = pollutionDegree;
    node->head = *head;
    if(ptr == NULL) {
        /*这个节点为首元节点*/
        node->before = *head;
        node->next = NULL;
        (*head)->next = node;
        updateID(head);
        listLen++;
        return;
    }
    if(insertID == 0) {
        /*插入首元结点*/
        node->next = (*head)->next;
        node->before = *head;
        ((*head)->next)->before = node;
        (*head)->next = node;
        updateID(head);
        listLen++;
        return;
    }
    /*非首元节点, 接到insertID的后面(头节点记为0号节点)*/
    for(i = 1; i < insertID && ptr->next != NULL; i++) {
        ptr = ptr->next;
    }
    /*注意，这里我们如果给予一个超过长度的id，则默认尾插*/
    if(ptr->next == NULL) {
        /*插入在尾节点后*/
        node->next = NULL;
    } else {
        node->next = ptr->next;
        (node->next)->before = node;
    }
    ptr->next = node;
    node->before = ptr;
    updateID(head);
    listLen++;
}
void deleteItem(elemStruct **head, int deleteID) {
    elemStruct *del = (*head)->next;
    int i;
    if(deleteID < 1) return;
    if(deleteID == 1) {
        /*删除首元节点*/
        if(del->next == NULL) {
            (*head)->next  = NULL;
        } else {
            (*head)->next = del->next;
            (del->next)->before = *head;
        }
        free(del);
        updateID(head);
        listLen--;
        return;
    }
    /*删除deleteID的节点*/
    for(i = 1; i < deleteID && del->next != NULL; i++) {
        del = del->next;
    }
    if(del->next == NULL) {
        /*删除尾节点*/
        (del->before)->next = NULL;
        free(del);
        updateID(head);
        listLen--;
        return;
    }
    (del->before)->next = del->next;
    (del->next)->before = del->before;
    free(del);
    updateID(head);
    listLen--;
}
elemStruct *getElementPointerById(elemStruct **head, int id) {
    /*让我想起了JavaScript里的document.getElementById*/
    /*注意, 这里是返回指针, 这样就可以直接操作结构体了*/
    elemStruct *temp = (*head)->next;
    while(temp != NULL) {
        if((temp)->id == id) {
            return temp;
        }
        temp = temp->next;
    }
    return NULL;
}
void clearList(elemStruct **head) {
    elemStruct *current = (*head)->next;
    elemStruct *nextNode;
    while (current != NULL) {
        nextNode = current->next;
        free(current);
        current = nextNode;
    }
    (*head)->next = NULL;
    listLen = 0;
}

/*-------------------FILE处理-------------------------*/
void xxcryptStr(char *str, char *_token) {/*decrypt and encrypt*/
    int i;
    int len = strlen(str);
    for(i = 0; i < len; i++) {
        *(str + i) ^= *(_token + (i % (strlen(_token))));
        if(*(str + i) == '\0') {
            *(str + i) ^= *(_token + (i % (strlen(_token))));/*加解密后变成\0的字母还原*/
        }
    }
}
void SetToken() {
    char tokenStr[11], confirmStr[11], tokenEncrypted[11];
    int tokenCorrespond = 0;
    int i;
    FILE *file;
    centerPrint(20, "Please set password to encrypt database,", 1);
    centerPrint(21, "no more than 10 letters:", 1);
    gotoxy(10, 22);
    scanf("%10s", tokenStr);
    while(strlen(tokenStr) == 0) {
        centerPrint(22, "Please type your password!", 3);
        scanf("%10s", tokenStr);
    }
    while(!tokenCorrespond) {
        centerPrint(20, "        Please confirm your passowrd:        ", 1);
        clearRow(21, 23);
        gotoxy(10, 21);
        scanf("%10s", confirmStr);
        for(i = 0; i < strlen(tokenStr); i++) {
            if(confirmStr[i] != tokenStr[i]) {
                centerPrint(22, "The two inputs don't match!", 3);
                centerPrint(23, "Press any key to retype.", 3);
                _getch();
                break;
            }
            if(i + 1 == strlen(tokenStr)) tokenCorrespond = 1;
        }
    }
    clearRow(20, 23);
    strcpy(token, tokenStr);
    file = fopen("privacyToken.txt", "w");
    if(file == NULL) {
        centerPrint(24, "Fail to write file! Press any key to exit.", 3);
        _getch();
        exit(0);
    }
    xxcryptStr(token, primaryToken);
    fwrite(token, 1, strlen(token), file); 
    fclose(file);
}
void login() {
    char loginStr[11];
    int i, loginCheckPasswd = 0;
    while(!loginCheckPasswd) {
        centerPrint(20, "Please type password to login", 1);
        clearRow(21, 23);
        memset(loginStr, 0, sizeof(loginStr));
        gotoxy(10, 21);
        scanf("%10s", loginStr);
        if(strlen(loginStr) != strlen(token)) {
            centerPrint(22, "password incorrect!", 2);
            centerPrint(23, "press any key to retype.", 2);
            _getch();
            continue;
        }
        loginCheckPasswd = 1;
        for(i = 0; i < strlen(token); i++) {
            if(token[i] != loginStr[i]) {
                loginCheckPasswd = 0;
                centerPrint(22, "password incorrect!", 2);
                centerPrint(23, "press any key to retype.", 2);
                _getch();
                break;
            }
        }
    }
    clearRow(20, 24);
}
void decryptFileXOR() {
    int file_len;
    FILE *file;
    file = fopen("privacyToken.txt", "r");
    if(file == NULL) {
        SetToken();
        xxcryptStr(token, primaryToken);
    } else {
        fseek(file, 0, SEEK_END);
        file_len = ftell(file);
        rewind(file);/*先获取文件长度，避免读取文件提前结束*/
        fread(token, 1, file_len, file);
        token[file_len] = '\0';
        xxcryptStr(token, primaryToken);
        login();
        fclose(file);
    }
    /*gotoxy(5, 35);
    printf("%d", strlen(token));*/
    
    /*centerPrint(24, token, 0);debug: to check decrypt*/
}

void changePasswd() {
    char initialToken[11];
    int isInitialPasswordCorrect = 0;
    int isCheckPasswordCorrect = 0;
    int i;
    menuClear();
    centerPrint(20, "please type initial password:", 2);
    while(!isInitialPasswordCorrect) {
        gotoxy(10, 21);
        scanf("%10s", initialToken);
        if(strlen(initialToken) != strlen(token)) {
            centerPrint(22, "password is incorrect!", 3);
            centerPrint(23, "press any key to retype", 3);
            _getch();
            clearRow(21, 23);
            continue;
        }
        isInitialPasswordCorrect = 1;/*长度正确，先假设密码正确*/
        for(i = 0; i < strlen(token); i++) {
            if(initialToken[i] != token[i]) {
                isInitialPasswordCorrect = 0;
                centerPrint(22, "password is incorrect!", 3);
                centerPrint(23, "press any key to retype", 3);
                _getch();
                clearRow(21, 23);
                continue;
            }
        }
    }
    clearRow(20, 23);
    SetToken();
    xxcryptStr(token, primaryToken);
}

void readData() {
    if(listLen != 0) {
        clearList(&elem);
        free(data);
        listLen = 0;
    }
    int file_len, i, dataCacheInt[7];
    FILE *file;
    time_t timeCache;
    char *dataLine, *datasentence, *linePtr, *sentencePtr, *locationCache;
    file = fopen("database.txt", "r");
    if(file == NULL) {
        return;/*后续代码可以通过listLen发现无数据*/
    } else {
        fseek(file, 0, SEEK_END);
        file_len = ftell(file);
        rewind(file);/*先获取文件长度，以分配数组内存*/
        data = malloc(sizeof(char) * file_len + 1);
        fread(data, 1, file_len, file);
        data[file_len] = '\0';
        #if _Decode_DEBUG
        printf("encode: %s\n", data);
        for (int i = 0; i < 40; i++) {
            printf("%02X|%02X ", (unsigned char)data[i], token[i % strlen(token)]);
        }
        printf("\n");
        system("pause");
        #endif
        xxcryptStr(data, token);
        fclose(file);
        dataLine = strtok_r(data, enterKeySplit, &linePtr);
        #if _Decode_DEBUG
        printf("decode: %s\n", dataLine);
        for (int i = 0; i < 40; i++) {
            printf("%02X ", (unsigned char)data[i]);
        }
        printf("\n");
        system("pause");
        #endif
        if(dataLine == NULL) {
            datasentence = strtok_r(linePtr, spaceKeySplit, &sentencePtr);
            dataCacheInt[1] = atoi(datasentence);
            datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
            timeCache = (time_t)atoi(datasentence);
            datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
            locationCache = datasentence;
            for(i = 4; i <= 7; i++) {
                datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
                dataCacheInt[i] = atoi(datasentence);
            }
            insertItem(&elem, dataCacheInt[1], timeCache, locationCache, dataCacheInt[4], dataCacheInt[5], dataCacheInt[6], dataCacheInt[7], listLen);
        }
        while(dataLine != NULL) {
            datasentence = strtok_r(dataLine, spaceKeySplit, &sentencePtr);
            dataCacheInt[1] = atoi(datasentence);
            datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
            timeCache = (time_t)atoi(datasentence);
            datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
            locationCache = datasentence;
            for(i = 4; i <= 7; i++) {
                datasentence = strtok_r(NULL, spaceKeySplit, &sentencePtr);
                dataCacheInt[i] = atoi(datasentence);
            }
            insertItem(&elem, dataCacheInt[1], timeCache, locationCache, dataCacheInt[4], dataCacheInt[5], dataCacheInt[6], dataCacheInt[7], listLen);
            dataLine = strtok_r(NULL, enterKeySplit, &linePtr);
        }
    }
}
void saveData() {
    if(listLen == 0) return;/*NoData*/
    FILE *file;
    char* output = NULL;
    size_t outputLen = 0, newStrLen;
    char cache[200], itemCache[100];
    int i, j;
    elemStruct *elemCache;
    file = fopen("database.txt", "w");
    if(file == NULL) {
        centerPrint(24, "Fail to write file! Press any key to exit.", 3);
        _getch();
        exit(0);
    }
    for(i = 1; i <= listLen; i++) {
        /*超级屎山来了!*/
        elemCache = getElementPointerById(&elem, i);
        strcpy(cache, "");
        itoa(elemCache->id, itemCache, 10);
        strcat(cache, itemCache);
        strcat(cache, " ");
        itoa(elemCache->time, itemCache, 10);
        strcat(cache, itemCache);
        strcat(cache, " ");
        strcat(cache, elemCache->location);
        strcat(cache, " ");
        itoa(elemCache->temperature, itemCache, 10);
        strcat(cache, itemCache);
        strcat(cache, " ");
        itoa(elemCache->humidity, itemCache, 10);
        strcat(cache, itemCache);
        strcat(cache, " ");
        itoa(elemCache->pollutionKind, itemCache, 10);
        strcat(cache, itemCache);
        strcat(cache, " ");
        itoa(elemCache->pollutionDegree, itemCache, 10);
        strcat(cache, itemCache);
        if(i != listLen) {
            cache[strlen(cache)] = (char)0xFF;   
            cache[strlen(cache) + 1] = '\0';
        }
        if(output == NULL) {
            output = malloc(1);
            output[0] = '\0';
        }
        newStrLen = strlen(cache);
        outputLen = strlen(output);
        output = realloc(output, outputLen + newStrLen + 1);
        strcat(output, cache);
    }
    outputLen = strlen(output);
    xxcryptStr(output, token);
    fwrite(output, 1, outputLen, file); 
    fclose(file);
}
void outputDatabase(elemStruct **head) {
    /*only used to debug and test database*/
    int i;
    elemStruct *cache;
    system("cls");
    for(i = 1; i <= listLen; i++) {
        cache = getElementPointerById(head, i);
        printf("id:%d time:%u location:%s temperature:%d humidity:%d pollutionKind:%d pollutionDegree:%d\n", cache->id, cache->time, cache->location, cache->temperature, cache->humidity, cache->pollutionKind, cache->pollutionDegree);
    }
}
/*-------------------GUI and Menu--------------------*/
void loading(const char* s) {
    centerPrint(25, s, 2);
}
void clearLoading() {
    centerPrint(25, "", 0);
}
void drawBox() {
    loading("drawing GUI...");
    /* 绘制外部图形 */
    gotoxy(0, 0);
    printf_yellow("╔");
    for(index1 = 1; index1 <= consoleWidth - 2; index1 ++) {
        printf_yellow("═");
    }
    printf_yellow("╗");
    for(index2 = 1; index2 <= consoleHeight - 2; index2 ++) {
        gotoxy(0, index2);
        printf_yellow("║");
        gotoxy(consoleWidth - 1, index2);
        printf_yellow("║");
    }
    gotoxy(0, consoleHeight - 1);
    printf_yellow("╚");
    for(index1 = 1; index1 <= consoleWidth - 2; index1 ++) {
        printf_yellow("═");
    }
    printf_yellow("╝");
}
void drawAscii() {
    /* 绘制ascii图画 */
    const int paintWidth = 28;
    const int paintLineBegin = 2;
    const int textLength = 34;/* City Environment Monitoring System */
    /* 由于有转义符, 所以这里不能用centerPrint函数, 否则会导致居中计算错误 */
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin);
    printf_green("   ____ ______ __  __  ____ ");
    Sleep(50);
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin + 1);
    printf_green("  / ___|  ____|  \\/  |/ ___|");
    Sleep(50);
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin + 2);
    printf_green(" | |   | |__  | \\  / | (__  ");
    Sleep(50);
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin + 3);
    printf_green(" | |   |  __| | |\\/| |\\__ \\ ");
    Sleep(50);
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin + 4);
    printf_green(" | |___| |____| |  | |___) |");
    Sleep(50);
    gotoxy((consoleWidth - paintWidth - 2) / 2 + 1, paintLineBegin + 5);
    printf_green("  \\____|______|_|  |_|____/ ");
    Sleep(50);
    gotoxy((consoleWidth - textLength - 2) / 2 + 1, paintLineBegin + 6);/* 打印字符(标题) */
    printf("\033[0m\033[1;31mC\033[0m\033[0m\033[1;33mity \033[0m\033[0m\033[1;31mE\033[0m\033[0m\033[1;33mnvironment \033[0m\033[0m\033[1;31mM\033[0m\033[0m\033[1;33monitoring \033[0m\033[0m\033[1;31mS\033[0m\033[0m\033[1;33mystem\033[0m");
}
void highlightMenuHover() {
    switch (menuHover)
    {
    case 1: centerPrint(menuLineBegin, ">Overview ", 4); break;
    case 2: centerPrint(menuLineBegin + 1, ">Data Query ", 4); break;
    case 3: centerPrint(menuLineBegin + 2, ">Import data ", 4); break;
    case 4: centerPrint(menuLineBegin + 3, ">Save data to ", 4); break;
    case 5: centerPrint(menuLineBegin + 4, ">Data prediction ", 4); break;
    case 6: centerPrint(menuLineBegin + 5, ">Settings ", 4); break;
    case 7: centerPrint(menuLineBegin + 6, ">exit ", 4); break;
    default: break;
    }
}
void drawMenu() {
    menuNum = 7;
    centerPrint(menuLineBegin, "Overview", 0);
    centerPrint(menuLineBegin + 1, "Data Query", 0);
    centerPrint(menuLineBegin + 2, "Import data", 0);
    centerPrint(menuLineBegin + 3, "Save data to", 0);
    centerPrint(menuLineBegin + 4, "Data prediction", 0);
    centerPrint(menuLineBegin + 5, "Settings", 0);
    centerPrint(menuLineBegin + 6, "exit", 0);
    highlightMenuHover();
}
void loadFile() {
    loading("loading files...");
}
void selectingMenu() {
    int chInput;
    while(1) {
        if(_kbhit()) {
            chInput = _getch();
            if(chInput == 0 || chInput == 224) {/*Arrow Key*/
                centerPrint(warningRow, "", 0);
                chInput = _getch();
                if(chInput == KEY_UP) {
                    /*UP*/
                    if(menuHover != 1) menuHover--;
                    drawMenu();
                    continue;
                } else if(chInput == KEY_DOWN) {
                    /*DOWN*/
                    if(menuHover != menuNum) menuHover++;
                    drawMenu();
                    continue;
                } else {
                    centerPrint(warningRow, "Please use Up or Down to select", 3);
                }
            } else if(chInput == KEY_ENTER) {
                /*ENTER*/
                isMenuChosen = 1;
                break;
            } else {
                centerPrint(warningRow, "Please use Up or Down to select", 3);
            }
        }
    }
    /*这时候退出循环则代表已经选择了*/
    switch (menuHover) {
        case 1: overviewBody(); break;
        case 2: dataQueryBody(); break;
        case 3: ImportDataBody(); break;
        case 4: SaveDataToBody(); break;
        case 5: DataPredictionBody(); break;
        case 6: settingsBody(); break;
        case 7: exitBody(); break;
    }
}
void menuInit() {
    drawBox();
    drawAscii();
    drawMenu();
    loadFile();
    clearLoading();
    selectingMenu();
}
/*--------------------Main Body-----------------*/

void convertIntoNormalTime(char *output, time_t timeToConvert, int type) {
    /*type:1-月日,2-完整*/
    struct tm *tm_local;
    tm_local = localtime(&timeToConvert);
    char buf1[16];
    char buf2[50];
    strftime(buf1, sizeof(buf1), "%b %d", tm_local);
    strftime(buf2, sizeof(buf2), "%Y-%m-%d %H:%M:%S", tm_local);
    if(type == 1) strcpy(output, buf1);
    else strcpy(output, buf2);
}
void printData() {
    int i;
    char time_month[16];
    char time_full[32];
    char pollutionKindStr[50];
    elemStruct *ptrToList = elem;
    clearRow(1, consoleHeight - 2);
    gotoxy(1, 1);
    printf("%-3.3s|%-7.7s|%-9.9s|%-4.4s°C|%-4.4s|%-7.7s|%-6.6s", "ID", "Time", "Location", "Tmp", "Hum", "Kind", "Degree");
    gotoxy(1, 2);
    printf("---|-------|---------|------|----|-------|------");
    for(i = 1; i <= listLen; i++) {
        gotoxy(1, i + 2);
        ptrToList = ptrToList->next;
        if(ptrToList->pollutionKind == 1) {
            strcpy(pollutionKindStr, "PM 2.5");
        } else {
            strcpy(pollutionKindStr, "NoData");
        }
        convertIntoNormalTime(time_month, ptrToList->time, 1);
        printf("%-3.3d|%-7.7s|%-9.9s|%-4.4d°C|%-4.4d|%-7.7s|%-6.6d",ptrToList->id, time_month, ptrToList->location, ptrToList->temperature, ptrToList->humidity, pollutionKindStr, ptrToList->pollutionDegree);
        #if _Print_DEBUG
        gotoxy(1, listLen + 3);/*一行一行打印*/
        system("pause");
        #endif
    }
}
void printConsole() {
    /*上下arrow key以选择, 然后数字键以操作*/
    centerPrint(consoleHeight - 5, "Use Arrow Key(UP and DOWN) to selcet;", 0);
    centerPrint(consoleHeight - 4, "Use numbers to operate, ESC to back", 0);
    centerPrint(consoleHeight - 3, "1: Add after item; 2: Delete item;        ", 0);
    centerPrint(consoleHeight - 2, "3: Sort item;      4: Change data of item.", 0);
}
void highlightData(int highlightLine, int highlightID) {
    elemStruct *ptrToHighlight;
    char pollutionKindStr[50];
    char time_month[16];
    char time_full[50];
    ptrToHighlight = getElementPointerById(&elem, highlightID);/*这里稍微违背了模块化, 直接用了全局变量elem, 主要是传进来太麻烦了*/
    convertIntoNormalTime(time_month, ptrToHighlight->time, 1);
    convertIntoNormalTime(time_full, ptrToHighlight->time, 2);
    gotoxy(1, highlightLine + 2);
    if(ptrToHighlight->pollutionKind == 1) {
        strcpy(pollutionKindStr, "PM 2.5");
    } else {
            strcpy(pollutionKindStr, "NoData");
    }
    printf("\033[0m\033[1;31;46m%-3.3d|%-7.7s|%-9.9s|%-4.4d°C|%-4.4d|%-7.7s|%-6.6d\033[0m",ptrToHighlight->id, time_month, ptrToHighlight->location, ptrToHighlight->temperature, ptrToHighlight->humidity, pollutionKindStr, ptrToHighlight->pollutionDegree);
    sideClear(1, 3);
    gotoxy(consoleWidth, 1);
    printf("\033[0m\033[1;32mID: %d; time: %s\033[0m", ptrToHighlight->id, time_full);
    gotoxy(consoleWidth, 2);
    printf("\033[0m\033[1;32mLocation: %s; Temperature: %d℃\033[0m", ptrToHighlight->location, ptrToHighlight->temperature);
    gotoxy(consoleWidth, 3);
    printf("\033[0m\033[1;32mHumidity: %d; Pollution: Kind: %s, Degree: %d\033[0m", ptrToHighlight->humidity, pollutionKindStr, ptrToHighlight->pollutionDegree);
}
void dehighlightData(int highlightLine, int highlightID) {/*这里我就直接把highlight复制过来了*/
    elemStruct *ptrToHighlight;
    char pollutionKindStr[50];
    char time_month[16];
    ptrToHighlight = getElementPointerById(&elem, highlightID);/*这里稍微违背了模块化, 直接用了全局变量elem, 主要是传进来太麻烦了*/
    convertIntoNormalTime(time_month, ptrToHighlight->time, 1);
    gotoxy(1, highlightLine + 2);
    if(ptrToHighlight->pollutionKind == 1) {
        strcpy(pollutionKindStr, "PM 2.5");
    } else {
            strcpy(pollutionKindStr, "NoData");
    }
    printf("%-3.3d|%-7.7s|%-9.9s|%-4.4d°C|%-4.4d|%-7.7s|%-6.6d",ptrToHighlight->id, time_month, ptrToHighlight->location, ptrToHighlight->temperature, ptrToHighlight->humidity, pollutionKindStr, ptrToHighlight->pollutionDegree);
}
void changeDataAPI(int changeID, int isChangingTime, int isChangingLocation, int isChangingTemperature, int isChangingHumidty, int isChangingPollutionKind, int isChangingPollutionDegree) {
    elemStruct *changingElem;
    struct tm t = {0};
    time_t timeCache;
    int cache;
    char cacheStr[100];
    int cursorX, cursorY;
    int i;
    changingElem = getElementPointerById(&elem, changeID);
    if(isChangingTime == 2) {/*auto*/
        timeCache = time(NULL);
        changingElem->time = timeCache;
    } else if(isChangingTime) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Year here (Number):");
        scanf("%d", &cache);
        t.tm_year = cache - 1900;
        sideClear(5, 5);
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Month here (Number):");
        scanf("%d", &cache);
        t.tm_mon  = cache - 1;
        sideClear(5, 5);
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Day here (Number):");
        scanf("%d", &cache);
        t.tm_mday = cache;
        sideClear(5, 5);
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Hour here (Number):");
        scanf("%d", &cache);
        t.tm_hour = cache;
        sideClear(5, 5);
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Min here (Number):");
        scanf("%d", &cache);
        t.tm_min  = cache;
        sideClear(5, 5);
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Sec here (Number):");
        scanf("%d", &cache);
        t.tm_sec  = cache;
        sideClear(5, 5);
        timeCache = mktime(&t);
        if(timeCache != -1) {
            changingElem->time = timeCache;
        } else {
            gotoxy(consoleWidth, 5);
            printf_red("Invaild Time. Time unchanged.");
            gotoxy(consoleWidth, 6);
            system("pause");
            sideClear(5, 6);
        }
    }
    if(isChangingLocation) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the Location here:");
        scanf("%49s", cacheStr);
        strcpy(changingElem->location, cacheStr);
        gotoxy(consoleWidth, 5);
        for(i = 1; i <= 50; i++) {
            printf(" ");
        }
    }
    if(isChangingTemperature) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the temperature here:");
        scanf("%d", &cache);
        changingElem->temperature = cache;
        sideClear(5, 5);
    }
    if(isChangingHumidty) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the humidty here:");
        scanf("%d", &cache);
        changingElem->humidity = cache;
        sideClear(5, 5);
    }
    if(isChangingPollutionKind) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the pollution kind here,");
        gotoxy(consoleWidth, 6);
        printf_yellow("1->PM2.5:");
        scanf("%d", &cache);
        changingElem->pollutionKind = cache;
        sideClear(5, 6);
    }
    if(isChangingPollutionDegree) {
        gotoxy(consoleWidth, 5);
        printf_yellow("please type the pollution degree here:");
        scanf("%d", &cache);
        changingElem->pollutionDegree = cache;
        sideClear(5, 5);
    }
    saveData();
}
void changeDataInConsole(int changeID, int changeLine) {
    int chInput, hightlightC = 1, hightlightC_old = 1;/*highlightC->hightlightColoum*/
    elemStruct *ptrToChangeElem;
    char pollutionKindStr[50];
    char time_month[16];
    ptrToChangeElem = getElementPointerById(&elem, changeID);
    convertIntoNormalTime(time_month, ptrToChangeElem->time, 1);
    if(ptrToChangeElem->pollutionKind == 1) {
        strcpy(pollutionKindStr, "PM 2.5");
    } else {
        strcpy(pollutionKindStr, "NoData");
    }
    clearRow(consoleHeight - 5, consoleHeight - 2);
    centerPrint(consoleHeight - 2, "USE left or right to choose, ENTER to change", 0);
    dehighlightData(changeID, changeLine);
    gotoxy(5, changeLine + 2);
    printf("\033[0m\033[1;31;46m%-7.7s\033[0m", time_month);
    while(chInput = _getch()) {
        if(chInput == 0 || chInput == 224) {
            chInput = _getch();
            if(chInput == KEY_RIGHT) {
                if(hightlightC < 6) hightlightC++;
            } else if(chInput == KEY_LEFT) {
                if(hightlightC > 1) hightlightC--;
            }
        } else if(chInput = KEY_ENTER) {
            switch (hightlightC)
            {
            case 1:
                changeDataAPI(changeID, 1, 0, 0, 0, 0, 0);
                break;
            case 2:
                changeDataAPI(changeID, 0, 1, 0, 0, 0, 0);
                break;
            case 3:
                changeDataAPI(changeID, 0, 0, 1, 0, 0, 0);
                break;
            case 4:
                changeDataAPI(changeID, 0, 0, 0, 1, 0, 0);
                break;
            case 5:
                changeDataAPI(changeID, 0, 0, 0, 0, 1, 0);
                break;
            case 6:
                changeDataAPI(changeID, 0, 0, 0, 0, 0, 1);
                break;
            default:
                break;
            }
            break;
        }
        if(hightlightC_old != hightlightC) {/*这样可以避免不必要的dehightlight-rehightlight*/
            hightlightC_old = hightlightC;
            dehighlightData(changeID, changeLine);
            switch (hightlightC)
            {
            case 1:
                gotoxy(5, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-7.7s\033[0m", time_month);
                break;
            case 2:
                gotoxy(13, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-9.9s\033[0m", ptrToChangeElem->location);
                break;
            case 3:
                gotoxy(23, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-4.4d°C\033[0m", ptrToChangeElem->temperature);
                break;
            case 4:
                gotoxy(30, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-4.4d\033[0m", ptrToChangeElem->humidity);
                break;
            case 5:
                gotoxy(35, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-7.7s\033[0m", pollutionKindStr);
                break;
            case 6:
                gotoxy(43, changeLine + 2);
                printf("\033[0m\033[1;31;46m%-6.6d\033[0m", ptrToChangeElem->pollutionDegree);
                break;
            default:
                break;
            }
        }
    }
    clearRow(1, consoleHeight - 3);
    printData();
    printConsole();
    highlightData(changeLine, changeID);
}
void exchangeListItem(elemStruct *item1, elemStruct *item2, bool *isSorted) {
    //这里的代码只适用于相邻交换.
    (*isSorted) = false;
    if(item2->next == NULL){
        item2->before = item1->before;
        item2->before->next = item2;
        item2->next = item1;
        item1->before = item2;
        item1->next = NULL;
        return;
    }
    elemStruct *item1before = item1->before;
    elemStruct *item2next = item2->next;
    item1before->next = item2;
    item2next->before = item1;
    item1->before = item2;
    item1->next = item2next;
    item2->before = item1before;
    item2->next = item1;
}
bool compareItemByTime(elemStruct *item1, elemStruct *item2, bool isOldToNew) {//true->need to exchange
    if(item1->time > item2->time) return isOldToNew;
    return !isOldToNew;
}
bool compareItemByDegree(elemStruct *item1, elemStruct *item2, bool isLowToHigh) {//true->need to exchange
    if(item1->pollutionDegree > item2->pollutionDegree) return isLowToHigh;
    return !isLowToHigh;
}
void bubbleSortList(elemStruct **head, int sortKind) {
    //由于我们采取双链表, 所以可以实现快排.使用hoare算法实现快排, 但是由于我们需要在每次交换后均使用updateID(为了判断left是否>right), 时间复杂度平均为n^2logn, 时间复杂度反而比冒泡的n^2高, 于是我们转而使用冒泡排序. 
    bool isSorted = false;
    #if _Sort_DEBUG
        int counter = 0;
    #endif
    #if _Inner_Sort_DEBUG
        int counter2 = 0;
    #endif
    while(!isSorted) {
        elemStruct *temp = (*head)->next;
        isSorted = true;
        while(temp->next != NULL) {
            if(sortKind == 1 && compareItemByTime(temp, temp->next, true)) exchangeListItem(temp, temp->next, &isSorted);
            else if(sortKind == 2 && compareItemByTime(temp, temp->next, false)) exchangeListItem(temp, temp->next, &isSorted);
            else if(sortKind == 3 && compareItemByDegree(temp, temp->next, true)) exchangeListItem(temp, temp->next, &isSorted);
            else if(sortKind == 4 && compareItemByDegree(temp, temp->next, false)) exchangeListItem(temp, temp->next, &isSorted);
            else temp = temp->next;
            #if _Inner_Sort_DEBUG
                counter2++;
                sidePrint(counter2, "", 0);
                elemStruct *debugTempNode = elem->next;
                for(int i = 1; i <= listLen; i++) {
                    printf("%d ", debugTempNode->id);
                    debugTempNode = debugTempNode->next;
                }
                printf("\n");
                getch();
            #endif
        }
        #if _Sort_DEBUG
            counter++;
            clearRow(1, consoleHeight - 2);
            sidePrint(counter, "sort!", 0);
            printData();
            system("pause");
        #endif
    }
    updateID(head);
}
void selectingDataOption(int *quitSignal) {
    int chInput;
    int highlightLine = 1, highlightID = 1;/*一个line一个id是为了以后如果要写滚动功能*/
    highlightData(highlightLine, highlightID);
    while(chInput = _getch()) {
        if(chInput == KEY_ESC) {
            *quitSignal = 1;
            clearRow(1, consoleHeight - 2);
            sideClear(1, consoleHeight - 2);
            return;
        }
        if(chInput == 0 || chInput == 224) {
            chInput = _getch();
            if(chInput == KEY_DOWN) {
                if(highlightID < listLen) {
                    dehighlightData(highlightLine, highlightID);
                    highlightData(++highlightLine, ++highlightID);
                }
            } else if(chInput == KEY_UP) {
                if(highlightID > 1) {
                    dehighlightData(highlightLine, highlightID);
                    highlightData(--highlightLine, --highlightID);
                }
            }
        } else if(chInput == '1') {
            insertItem(&elem, 1, 1, "NoData", 0, 0, 0, 0, highlightID++);
            changeDataAPI(highlightID, 2, 1, 1, 1, 1, 1);
            clearRow(1, consoleHeight - 3);
            highlightLine++;
            printData();
            printConsole();
            highlightData(highlightLine, highlightID);
        } else if(chInput == '2') {
            if(listLen == 1) {
                centerPrint(consoleHeight - 3, "ONLY 1 item left, cannot delete.", 2);
                centerPrint(consoleHeight - 2, "Press any key to continue...", 2);
                _getch();
                clearRow(consoleHeight - 3, consoleHeight - 2);
                printConsole();
                continue;
            }
            deleteItem(&elem, highlightID);
            saveData();
            clearRow(1, consoleHeight - 3);
            printData();
            printConsole();
            if(highlightLine != 1) {
                highlightData(--highlightLine, --highlightID);
            } else  highlightData(highlightLine, highlightID);
        } else if(chInput == '3') {
            /*sort item*/
            clearRow(consoleHeight - 5, consoleHeight - 2);
            int inputNum;
            centerPrint(consoleHeight - 5, "Sort by which?", 0);
            centerPrint(consoleHeight - 4, "1:time, old to new; 2: time, new to old;", 0);
            centerPrint(consoleHeight - 3, "3:degree, low to high; 4: degree, high to low.", 0);
            centerPrint(consoleHeight - 2, "Please input Number:", 0);
            scanf("%d", &inputNum);
            bubbleSortList(&elem, inputNum);
            saveData();
            clearRow(1, consoleHeight - 2);
            printData();
            printConsole();
            highlightData(highlightLine, highlightID);
        } else if(chInput == '4') {
            changeDataInConsole(highlightID, highlightLine);
        }
    }
}
void dataQueryBody() {
    /*超出一页的处理先不做, 若有空余时间再做*/
    int isExitToHome = 0;
    printData();
    printConsole();
    while(!isExitToHome) {
        selectingDataOption(&isExitToHome);
    }
}
void ImportDataBody() {
    OPENFILENAME ofn;/*选择文件初始化*/
    DWORD err;
    char fileLocation[MAX_PATH] = {0};
    char databaseLocation[100];/*当前路径*/
    char *cutPtr = NULL;/*我们要用这个截断location的自身程序文件*/
    strcpy(databaseLocation, _pgmptr);
    cutPtr = strrchr(databaseLocation, '\\');
    if(cutPtr) *cutPtr = '\0';
    strcat(databaseLocation, "\\database.txt");
    ZeroMemory(&ofn, sizeof(ofn));
    ofn.lStructSize = sizeof(ofn);
    ofn.hwndOwner = NULL;
    ofn.lpstrFile = fileLocation;
    ofn.nMaxFile = sizeof(fileLocation);
    ofn.lpstrFilter = "Database Files\0*.txt\0All Files\0*.*\0";
    ofn.nFilterIndex = 1;
    ofn.Flags = OFN_PATHMUSTEXIST | OFN_FILEMUSTEXIST;/*当然，我们的文件和路径必须存在*/
    menuClear();
    centerPrint(menuLineBegin, "please select your database file.", 1);
    centerPrint(menuLineBegin + 1, "please make sure your file use same password!", 2);
    centerPrint(menuLineBegin + 2, "Press any key to select file.", 1);
    _getch();
    if(GetOpenFileName(&ofn)) {
        if(!CopyFile(fileLocation, databaseLocation, FALSE)) {
            err = GetLastError();
            printf("error code:%lu\n", err);
            system("pause");
            exit(0);
        }
    }
    readData();
}
void SaveDataToBody() {
    OPENFILENAME ofn;/*选择文件初始化*/
    DWORD err;
    char fileLocation[MAX_PATH] = "database.txt";
    char databaseLocation[100];/*当前路径*/
    char *cutPtr = NULL;/*我们要用这个截断location的自身程序文件*/
    strcpy(databaseLocation, _pgmptr);
    cutPtr = strrchr(databaseLocation, '\\');
    if(cutPtr) *cutPtr = '\0';
    strcat(databaseLocation, "\\database.txt");
    ZeroMemory(&ofn, sizeof(ofn));
    ofn.lStructSize = sizeof(ofn);
    ofn.hwndOwner = NULL;
    ofn.lpstrFile = fileLocation;
    ofn.nMaxFile = sizeof(fileLocation);
    ofn.lpstrFilter = "Database Files\0*.txt\0All Files\0*.*\0";
    ofn.nFilterIndex = 1;
    ofn.Flags = OFN_OVERWRITEPROMPT;/*自动提示是否覆盖*/
    ofn.lpstrDefExt = "txt";/*默认扩展名*/
    saveData();
    menuClear();
    centerPrint(menuLineBegin, "please select where to save", 1);
    centerPrint(menuLineBegin + 1, "Press any key to select file.", 1);
    _getch();
    if(GetSaveFileName(&ofn)) {
        saveData();
        if(!CopyFile(databaseLocation, fileLocation, FALSE)) {
            err = GetLastError();
            printf("error code:%lu\n", err);
            system("pause");
            exit(0);
        }
    }
}
void DataPredictionBody() {
    const int step = 5;//总共分为五个实际数据点
    //插值计算五个数据点
    unsigned int timeDataSteps[8];
    long long degreeDataSteps[8];
    //init
    for(int i = 1; i <= 7 ; i++) degreeDataSteps[i] = 0;
    elemStruct *temp = elem->next;
    unsigned int timeOldest = temp->time, timeNewest = temp->time;
    for(int i = 1; i <= listLen; i++) {
        if(temp->time < timeOldest) timeOldest = temp->time;
        if(temp->time > timeNewest) timeNewest = temp->time;
        if(i != listLen) temp = temp->next;
    }
    #if _Prediction_DEBUG
        system("cls");
        printf("Checkpoint 1");
        system("pause");
    #endif
    timeDataSteps[1] = timeOldest;
    timeDataSteps[5] = timeNewest;
    for(int i = 2; i <= 4; i++) {
        if(timeNewest == timeOldest) timeDataSteps[i] = timeOldest;
        else timeDataSteps[i] = floor(timeOldest + (timeNewest - timeOldest) * (i - 1) / 4);
    }
    #if _Prediction_DEBUG
        system("cls");
        printf("Checkpoint 2");
        system("pause");
        system("cls");
    #endif
    for(int i = 1; i <= 5; i++) {
        temp = elem->next;
        timeOldest = 0, timeNewest = 4294967295;
        int degree1 = 0, degree2 = 9999;
        for(int j = 1; j <= listLen; j++) {
            if(temp->time <= timeDataSteps[i] && temp->time >= timeOldest) {
                timeOldest = temp->time;
                degree1 = temp->pollutionDegree;
            }
            if(temp->time >= timeDataSteps[i] && temp->time <= timeNewest) {
                timeNewest = temp->time;
                degree2 = temp->pollutionDegree;
            }
            if(j != listLen) temp = temp->next;
        }
        if(timeNewest == timeOldest) degreeDataSteps[i] = floor(degree1);
        else {
            double slope = ( (double)(degree2 - degree1) ) / ( (double)(timeNewest - timeOldest) );
            double interp = (double)degree1 + slope * ( (double)(timeDataSteps[i] - timeOldest) );
            degreeDataSteps[i] = (long long)llround(interp);
        }//插值计算
        #if _Prediction_DEBUG_Detailed
            printf("degree1: %d; degree2: %d; timeNewest: %u; timeOldest: %u; timeDataSteps: %u; degreeDataSteps: %lld\n", degree1, degree2, timeNewest, timeOldest, timeDataSteps[i], degreeDataSteps[i]);
        #endif
    }
    #if _Prediction_DEBUG_Detailed
        system("pause");
    #endif
    //最小二乘法求解拟合一维函数
    system("cls");
    #if _Prediction_DEBUG
        for(int i = 1; i <= 5; i++) {
            printf("time: %u; degree: %d\n", timeDataSteps[i], degreeDataSteps[i]);
        }
        system("pause");
        system("cls");
    #endif
    //设函数的方程为bx+a
    double equation_b, equation_a;
    int XiYiSum = 0, YSum = 0;
    for(int i = 1; i <= 5; i++) {
        XiYiSum += (i - 1) * degreeDataSteps[i];
        YSum += degreeDataSteps[i];
    }
    equation_b = ((double)XiYiSum - 5 * 2 * (double)YSum / 5) / (30.0 - 5.0 * 2.0 * 2);
    equation_a = YSum / 5.0 - equation_b * 2.0;
    gotoxy(0, 31);
    printf("equation:y=%lfx+%lf", equation_b, equation_a);
    int yMax = 0;
    for(int i = 1; i <= 5; i ++) {
        if(degreeDataSteps[i] > yMax) yMax = degreeDataSteps[i];
    }
    if(yMax == 0) yMax = 1;
    //计算拟合6，7点
    degreeDataSteps[6] = equation_b * 5 + equation_a;
    degreeDataSteps[7] = equation_b * 6 + equation_a;
    if(yMax < degreeDataSteps[7]) yMax = degreeDataSteps[7];
    timeDataSteps[6] = timeDataSteps[1] + (unsigned int)(timeDataSteps[5] - timeDataSteps[1]) * 6 / 5.0;
    timeDataSteps[7] = timeDataSteps[1] + (unsigned int)(timeDataSteps[5] - timeDataSteps[1]) * 7 / 5.0;
    //绘制图形
    gotoxy(0, 0);
    printf("%ld\n", yMax);
    printf("↑\n");
    for(int i = 1; i <= 29; i++) {
        printf("|");
        if(i != 29) printf("\n");
    }
    for(int i = 1; i <= 68; i++) {
        printf("-");
    }
    printf("→");//绘制高30宽70的图表
    //先画线再画点, 这样可以避免线覆盖点
    for(int i = 1; i <= 70; i++) {
        double xConverted = (i - 1) / 10.0;
        double heightConverted = (equation_b * xConverted + equation_a);
        gotoxy(i - 1, 30 - (int)round((double)(heightConverted) / (double)yMax * 30));
        if((int)round((double)(heightConverted) / (double)yMax * 30) < 0) continue;
        printf_green("·");
    }
    int xOutput[8], yOutput[8];
    for(int i = 1; i <= 7; i++) {
        xOutput[i] = (i - 1) * 10;
        yOutput[i] = 30 - (int)round((double)degreeDataSteps[i] / (double)yMax * 30);
        gotoxy(xOutput[i], yOutput[i]);
        if(i <= 5) printf_yellow("O");
        else printf_red("@");
    }
    #if _Prediction_DEBUG
        system("pause");
    #endif
    char time_full[8][50];
    for(int i = 1; i <= 7; i++) {
        convertIntoNormalTime(time_full[i], timeDataSteps[i], 2);
    }
    gotoxy(xOutput[1], yOutput[1]);
    printf_highlight("O");
    gotoxy(0, 32);
    printf("Use left or right to check details. ESC to exit.\ntime(Interpolation):%s, pollution degree(Interpolation):%lld", time_full[1], degreeDataSteps[1]);
    int highlightData = 1;
    //显示详细信息
    int chInput;
    while(chInput = _getch()) {
        if(chInput == 0 || chInput == 224) {
            chInput = _getch();
            if(chInput == KEY_LEFT) {
                if(highlightData == 1) continue;
                gotoxy(xOutput[highlightData], yOutput[highlightData]);
                if(highlightData >= 6)  printf_red("@");
                else printf_yellow("O");
                highlightData--;
                gotoxy(xOutput[highlightData], yOutput[highlightData]);
                if(highlightData >= 6)  printf_highlight("@");
                else printf_highlight("O");
                gotoxy(0, 33);
                printf("                                                                                                                       ");
                gotoxy(0, 33);
                printf("time(Interpolation):%s, pollution degree(Interpolation):%lld", time_full[highlightData], degreeDataSteps[highlightData]);
            } else if(chInput == KEY_RIGHT) {
                if(highlightData == 7) continue;
                gotoxy(xOutput[highlightData], yOutput[highlightData]);
                if(highlightData >= 6)  printf_red("@");
                else printf_yellow("O");
                highlightData++;
                gotoxy(xOutput[highlightData], yOutput[highlightData]);
                if(highlightData >= 6)  printf_highlight("@");
                else printf_highlight("O");
                gotoxy(0, 33);
                printf("                                                                                                                       ");
                gotoxy(0, 33);
                printf("time(Interpolation):%s, pollution degree(Interpolation):%lld", time_full[highlightData], degreeDataSteps[highlightData]);
            }
        } else if(chInput == KEY_ESC) break;
    }
    system("cls");
}
void overviewBody() {
    clearRow(1, consoleHeight - 2);
    unsigned int timeEarliest, timeLatest, pollutionHighestTime, pollutionLowestTime;
    int pollutionHighest = -1, pollutionLowest = 9999;
    //time init
    if(listLen == 1 && elem->next->time == 0) {
        centerPrint(1, "No Data", 1);
        _getch();
        return;
    }
    timeEarliest = elem->next->time;
    timeLatest = elem->next->time;
    pollutionHighestTime = elem->next->time;
    pollutionLowestTime = elem->next->time;
    pollutionHighest = elem->next->pollutionDegree;
    pollutionLowest = elem->next->pollutionDegree;
    elemStruct *temp = elem->next;
    for(int i = 2; i <= listLen; i++) {
        temp = temp->next;
        if(timeEarliest > temp->time) {
            timeEarliest = temp->time;
        }
        if(timeLatest < temp->time) {
            timeLatest = temp->time;
        }
        if(pollutionHighest < temp->pollutionDegree) {
            pollutionHighest = temp->pollutionDegree;
            pollutionHighestTime = temp->time;
        }
        if(pollutionLowest > temp->pollutionDegree) {
            pollutionLowest = temp->pollutionDegree;
            pollutionLowestTime = temp->time;
        }
    }
    char outputStrCache[100], timeCache[50], otherStrCache[50];
    strcpy(outputStrCache, "Record from ");
    convertIntoNormalTime(timeCache, timeEarliest, 2);
    strcat(outputStrCache, timeCache);
    centerPrint(1, outputStrCache, 1);
    strcpy(outputStrCache, "To ");
    convertIntoNormalTime(timeCache, timeLatest, 2);
    strcat(outputStrCache, timeCache);
    centerPrint(2, outputStrCache, 1);
    strcpy(outputStrCache, "Highest pollution degree: ");
    itoa(pollutionHighest, otherStrCache, 10);
    strcat(outputStrCache, otherStrCache);
    centerPrint(4, outputStrCache, 2);
    strcpy(outputStrCache, "At ");
    convertIntoNormalTime(timeCache, pollutionHighestTime, 2);
    strcat(outputStrCache, timeCache);
    centerPrint(5, outputStrCache, 2);
    strcpy(outputStrCache, "Lowest pollution degree: ");
    itoa(pollutionLowest, otherStrCache, 10);
    strcat(outputStrCache, otherStrCache);
    centerPrint(7, outputStrCache, 1);
    strcpy(outputStrCache, "At ");
    convertIntoNormalTime(timeCache, pollutionLowestTime, 2);
    strcat(outputStrCache, timeCache);
    centerPrint(8, outputStrCache, 1);
    centerPrint(10, "Press any key to return", 0);
    _getch();
    system("cls");
}
void settingsBody() {
    int chInput;
    menuClear();
    centerPrint(menuLineBegin, "Settings", 1);
    centerPrint(menuLineBegin + 1, ">Change Password ", 4);/*目前只做了更改密码，所以一来就显示选中，是一个假的选择菜单*/
    centerPrint(menuLineBegin + 3, "use Arrow key to select, ESC to back", 0);
    while(1) {
        if(_kbhit()) {
            chInput = _getch();
            if(chInput == KEY_ENTER) {
                changePasswd();
                break;
            } else if(chInput == KEY_ESC) {
                menuClear();
                break;
            }
        }
    }
    drawMenu();
    selectingMenu();

}
void exitBody() {
    saveData();
    exit(0);
}
int main(void) {
    /*list init*/
    elementsInit(&elem);
    /*main body*/
    HideCursor();
    system("cls");
    variableInit();
    drawBox();
    loading("decryping file...");
    drawAscii();
    decryptFileXOR();
    readData();
    if(listLen == 0) {
        /*init*/
        insertItem(&elem, 1, 0, "init", 0, 0, 0, 0, 0);
    }
    time_t seconds;
    /*debug*/
    /*seconds = time(NULL);
    insertItem(&elem, 1, seconds, "XJTU", 15, 30, 1, 50, 0);
    outputDatabase(&elem);
    system("pause");/*debug*/
    while(1) {
        menuInit();
    }
    /*debug:
    time_t seconds;
    seconds = time(NULL);
    insertItem(&elem, 1, seconds, "XJTU", 15, 30, 1, 50, 0);
    outputDatabase(&elem);
    saveData();
    system("pause");*/
    return 0;
}