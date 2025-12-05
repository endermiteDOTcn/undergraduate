#include <stdio.h>
#include <math.h>
#include <string.h>
const int stepMax = 150;
int main()
{
    //heading: 0:north, 1: east, 2:south, 3:west
    int indexCache, indexCache2, JohnX, JohnY, CX, CY, JohnHeading = 0, CHeading = 0, stepCount = 1;
    char map[11][11];
    for(indexCache2 = 1; indexCache2 <= 10; indexCache2++) {
        for(indexCache = 1; indexCache <= 10; indexCache++) {
            scanf("%c", &map[indexCache][indexCache2]);
            if(map[indexCache][indexCache2] == 'F') {JohnX = indexCache; JohnY = indexCache2;}
            if(map[indexCache][indexCache2] == 'C') {CX = indexCache; CY = indexCache2;}
        }
        if(indexCache2 != 10)    scanf("\n");
    }
    while(stepCount <= stepMax) {
        if((JohnHeading % 4) == 0) {
            if(map[JohnX][JohnY - 1] != '*' && JohnY != 1)    JohnY--;
            else    JohnHeading++;
        }   else if((JohnHeading % 4) == 1) {
            if(map[JohnX + 1][JohnY] != '*' && JohnX != 10)    JohnX++;
            else    JohnHeading++;
        }   else if((JohnHeading % 4) == 2) {
            if(map[JohnX][JohnY + 1] != '*' && JohnY != 10)    JohnY++;
            else    JohnHeading++;
        }   else if((JohnHeading % 4) == 3) {
            if(map[JohnX - 1][JohnY] != '*' && JohnX != 1)    JohnX--;
            else    JohnHeading++;
        }
        if((CHeading % 4) == 0) {
            if(map[CX][CY - 1] != '*' && CY != 1)    CY--;
            else    CHeading++;
        }   else if((CHeading % 4) == 1) {
            if(map[CX + 1][CY] != '*' && CX != 10)    CX++;
            else    CHeading++;
        }   else if((CHeading % 4) == 2) {
            if(map[CX][CY + 1] != '*' && CY != 10)    CY++;
            else    CHeading++;
        }   else if((CHeading % 4) == 3) {
            if(map[CX - 1][CY] != '*' && CX != 1)    CX--;
            else    CHeading++;
        }
        if(CX == JohnX && CY == JohnY)  {printf("%d", stepCount); return 0;}
        stepCount++;
    }
    printf("0");
    return 0;
}
