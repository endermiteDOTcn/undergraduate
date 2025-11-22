#include <stdio.h>
#include <math.h>
#include <string.h>

int needToSwapPrimary(int before, int after) {
    return before > after;
}

void swapPrimary(int *before, int *after, int *flag) {
    int beforeNum = *before;
    int afterNum = *after;
    *before = afterNum;
    *after = before;
    *flag = !*flag;
}

void bubbleSortPrimary(int *arrayToSort) {
    int strLength = strlen(arrayToSort);
    int isSorted = 0;
    while(!isSorted) {
        isSorted = 1;
        for(int i = 0; i < strLength; i++) {
            if(needToSwapPrimary(arrayToSort[i], arrayToSort[i + 1])) swapPrimary(&arrayToSort[i], &arrayToSort[++i], &isSorted);
        }
    }
}

void mergeSortPrimary(int *arrayToSort) {
    
}


int main()
{
    
    return 0;
}