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

void bubbleSortPrimary(int *sourceArray) {
    int strLength = strlen(sourceArray);
    int isSorted = 0;
    while(!isSorted) {
        isSorted = 1;
        for(int i = 0; i < strLength; i++) {
            if(needToSwapPrimary(sourceArray[i], sourceArray[i + 1])) swapPrimary(&sourceArray[i], &sourceArray[++i], &isSorted);
        }
    }
}

void mergePrimary(int *sourceArray, int *tempArray, int begin, int end) {
    int mid = begin + (end - begin) / 2;
    int beginPtr = begin, midPtr = mid, tempPtr = begin;
    while(beginPtr < mid && midPtr <= end) {
        if(needToSwapPrimary(sourceArray[beginPtr], sourceArray[midPtr])) tempArray[tempPtr++] = sourceArray[midPtr++];
        else tempArray[tempPtr++] = sourceArray[beginPtr++];
    }
    while(beginPtr < mid) tempArray[tempPtr++] = sourceArray[beginPtr++];
    while(midPtr <= end) tempArray[tempPtr++] = sourceArray[midPtr++];
    for(int i = begin; i <= end; i++) sourceArray[i] = tempArray[i];
}

void mergeSortPrimary(int *sourceArray, int *tempArray, int begin, int end) {
    if(begin >= end) return;
    int mid = begin + (end - begin) / 2;
    mergeSortPrimary(sourceArray, tempArray, begin, mid);
    mergeSortPrimary(sourceArray, tempArray, mid + 1, end);
    mergePrimary(sourceArray, tempArray, begin, end);
}


int main()
{
    
    return 0;
}