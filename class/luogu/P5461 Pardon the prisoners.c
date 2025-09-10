#include <stdio.h>
#include <math.h>
#include <string.h>
int sqLengthInput, sqLength = 1, sq[1025][1025];
void pardon(int indexX, int indexY, int length) {
    if(length == 1)  return;
    int lengthNow = length / 2;
    int x = indexX, y = indexY;
    for(; x < indexX + lengthNow; x++) {
        for(y = indexY; y < indexY + lengthNow; y++) {
            sq[x][y] = 0;
            //printf("YES\n");
        }
    }
    pardon(x, y, lengthNow);
    pardon(indexX, y, lengthNow);
    pardon(x, indexY, lengthNow);
}
int main()
{
    //set up
    for (int i = 1; i <= 1024; i++) {
        for (int j = 1; j <= 1024; j++) {
            sq[i][j] = 1;
        }
    }
    scanf("%d", &sqLengthInput);
    for(int i = 1; i <= sqLengthInput; i++) {
        sqLength *= 2;
    }
    //printf("%d\n", sqLength);
    pardon(1, 1, sqLength);
    for(int x = 1; x <= sqLength; x++) {
        for(int y = 1; y <= sqLength; y++) {
            printf("%d", sq[x][y]);
            if(y != sqLength)   printf(" ");
        }
        if (x != sqLength)  printf("\n");
    }
    return 0;
}
