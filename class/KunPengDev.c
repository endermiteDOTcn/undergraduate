#include <stdio.h>
#include <math.h>
#include <string.h>
#include <time.h>
#include <stdlib.h>
#include <arm_neon.h>
#include <stdbool.h>
#include "km.h"

double now() {
    struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1000.0 + t.tv_nsec / 1e6;
}



int needToSwapPrimary(int before, int after) {
    return before > after;
}

void swapPrimary(int *before, int *after, int *flag) {
    int beforeNum = *before;
    int afterNum = *after;
    *before = afterNum;
    *after = beforeNum;
    if(flag != NULL) *flag = 0;
}

void bubbleSortPrimary(int *sourceArray, int strLength) {
    int isSorted = 0;
    while(!isSorted) {
        isSorted = 1;
        for(int i = 0; i < strLength - 1; i++) {
            if(needToSwapPrimary(sourceArray[i], sourceArray[i + 1])) swapPrimary(&sourceArray[i], &sourceArray[i + 1], &isSorted);
        }
    }
}

void mergePrimary(int *sourceArray, int *tempArray, int begin, int end, int mid) {
    int beginPtr = begin, midPtr = mid + 1, tempPtr = begin;
    while(beginPtr != mid + 1 && midPtr != end + 1) {
        if(needToSwapPrimary(sourceArray[beginPtr], sourceArray[midPtr])) tempArray[tempPtr++] = sourceArray[midPtr++];
        else tempArray[tempPtr++] = sourceArray[beginPtr++];
    }
    while(beginPtr != mid +1) tempArray[tempPtr++] = sourceArray[beginPtr++];
    while(midPtr != end + 1) tempArray[tempPtr++] = sourceArray[midPtr++];
    for(int i = begin; i <= end; i++) sourceArray[i] = tempArray[i];
}

void mergeSortPrimary(int *sourceArray, int *tempArray, int begin, int end) {
    if(begin >= end) return;
    int mid = begin + (end - begin) / 2;
    mergeSortPrimary(sourceArray, tempArray, begin, mid);
    mergeSortPrimary(sourceArray, tempArray, mid + 1, end);
    mergePrimary(sourceArray, tempArray, begin, end, mid);
}

void sectionSortPrimary(int *sourceArray, int strLength) {
    for(int i = 0; i < strLength - 1; i++) {
        int lowest = sourceArray[i], lowestIndex = i;
        for(int j = i + 1; j < strLength; j++) {
            if(lowest > sourceArray[j]) {
                lowest = sourceArray[j];
                lowestIndex = j;
            }
        }
        if(lowestIndex != i) swapPrimary(&sourceArray[i], &sourceArray[lowestIndex], NULL);
    }
}

void randomArrayPrimary(int *sourceArray, int randSeed, int length, int maxNum) {
    srand(randSeed);
    for(int i = 0; i < length; i++) {
        sourceArray[i] = rand() % maxNum;
    }
}

int confirmSortedPrimary(int *sourceArray, int strLength) {
    for(int i = 0 ; i < strLength - 1; i++) {
        if(sourceArray[i] > sourceArray[i + 1]) return 0;
    }
    return 1;
}

void mergeNeon(int *sourceArray, int *tempArray, int begin, int end, int mid) {
    int beginPtr = begin;
    int midPtr = mid + 1;
    int tempPtr = begin;
    while (beginPtr <= mid && midPtr <= end) {
        if (sourceArray[beginPtr] <= sourceArray[midPtr]) {
            tempArray[tempPtr++] = sourceArray[beginPtr++];
        } else {
            tempArray[tempPtr++] = sourceArray[midPtr++];
        }
    }
    while (beginPtr <= mid) {
        int remain = mid - beginPtr + 1;
        if (remain >= 4) {
            int32x4_t vec = vld1q_s32(&sourceArray[beginPtr]);
            vst1q_s32(&tempArray[tempPtr], vec);
            beginPtr += 4;
            tempPtr += 4;
        } else {
            tempArray[tempPtr++] = sourceArray[beginPtr++];
        }
    }
    while (midPtr <= end) {
        int remain = end - midPtr + 1;
        if (remain >= 4) {
            int32x4_t vec = vld1q_s32(&sourceArray[midPtr]);
            vst1q_s32(&tempArray[tempPtr], vec);
            midPtr += 4;
            tempPtr += 4;
        } else {
            tempArray[tempPtr++] = sourceArray[midPtr++];
        }
    }
    for (int i = begin; i <= end; i++) {
        sourceArray[i] = tempArray[i];
    }
}

void mergeSortNeon(int *sourceArray, int *tempArray, int begin, int end) {
    if(begin >= end) return;
    int mid = begin + (end - begin) / 2;
    mergeSortNeon(sourceArray, tempArray, begin, mid);
    mergeSortNeon(sourceArray, tempArray, mid + 1, end);
    mergeNeon(sourceArray, tempArray, begin, end, mid);
}

bool all_lt(int32_t x, int32x4_t vecB) {
    int32x4_t vecA = vdupq_n_s32(x);
    uint32x4_t mask = vcltq_s32(vecA, vecB);
    return vminvq_u32(mask) == 0xFFFFFFFF;
}

void sectionSortNeon(int *sourceArray, int strLength) {
    for(int i = 0; i < strLength - 1; i++) {
        int lowest = sourceArray[i], lowestIndex = i;
        for(int j = i + 1; j < strLength; j++) {
            if(j < strLength - 4) {
                int32x4_t vecToCompare = vld1q_s32(&sourceArray[j]);
                if(all_lt(lowest, vecToCompare)) {
                    j += 3;
                    continue;
                }
            }
            if(lowest > sourceArray[j]) {
                lowest = sourceArray[j];
                lowestIndex = j;
            }
        }
        if(lowestIndex != i) swapPrimary(&sourceArray[i], &sourceArray[lowestIndex], NULL);
    }
}

void bubbleSortNeon(int *sourceArray, int strLength) {
    int isSorted = 0;
    while(!isSorted) {
        isSorted = 1;
        for(int i = 0; i < strLength - 1; i++) {
            if(sourceArray[i] > sourceArray[i + 1]) {
                int32x2_t vpair = vld1_s32(&sourceArray[i]);
                int32x2_t vmax = vpmax_s32(vpair, vpair);
                int32x2_t vmin = vpmin_s32(vpair, vpair);
                sourceArray[i] = vget_lane_s32(vmin, 0);
                sourceArray[i + 1] = vget_lane_s32(vmax, 0);
                isSorted = 0;
            }
        }
    }
}

void bubbleSortKML(int *sourceArray, int strLength) {
    int isSorted = 0;
    while(!isSorted) {
        isSorted = 1;
        for(int i = 0; i < strLength - 1; i++) {
            if(sourceArray[i] > sourceArray[i + 1]) {
                int max = (int)fmax((double)sourceArray[i], (double)sourceArray[i + 1]);
                int min = (int)fmin((double)sourceArray[i], (double)sourceArray[i + 1]);
                sourceArray[i] = min;
                sourceArray[i + 1] = max;
                isSorted = 0;
            }
        }
    }
}

void sectionSortKML(int *sourceArray, int strLength) {
    for(int i = 0; i < strLength - 1; i++) {
        int lowest = sourceArray[i], lowestIndex = i;
        for(int j = i + 1; j < strLength; j++) {
            if(fmax((double)lowest, (double)sourceArray[j]) == lowest) {
                lowest = sourceArray[j];
                lowestIndex = j;
            }
        }
        if(lowestIndex != i) swapPrimary(&sourceArray[i], &sourceArray[lowestIndex], NULL);
    }
}

void mergeKML(int *sourceArray, int *tempArray, int begin, int end, int mid) {
    int beginPtr = begin, midPtr = mid + 1, tempPtr = begin;
    while(beginPtr != mid + 1 && midPtr != end + 1) {
        if(fmax((double)sourceArray[midPtr], (double)sourceArray[beginPtr]) == sourceArray[beginPtr]) tempArray[tempPtr++] = sourceArray[midPtr++];
        else tempArray[tempPtr++] = sourceArray[beginPtr++];
    }
    while(beginPtr != mid +1) tempArray[tempPtr++] = sourceArray[beginPtr++];
    while(midPtr != end + 1) tempArray[tempPtr++] = sourceArray[midPtr++];
    for(int i = begin; i <= end; i++) sourceArray[i] = tempArray[i];
}

void mergeSortKML(int *sourceArray, int *tempArray, int begin, int end) {
    if(begin >= end) return;
    int mid = begin + (end - begin) / 2;
    mergeSortKML(sourceArray, tempArray, begin, mid);
    mergeSortKML(sourceArray, tempArray, mid + 1, end);
    mergeKML(sourceArray, tempArray, begin, end, mid);
}

int main()
{
    int tempArray[100000], numArray[100000], randSeed;
    printf("Please input your random seed:");
    scanf("%d", &randSeed);
    double wholeStartTime = now();
    /*------------------------- Main program -------------------------*/
    /*------------------------- Base program -------------------------*/
    double baseStartTime = now();
    randomArrayPrimary(numArray, randSeed, 10000, 100000);
    bubbleSortPrimary(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nBase Bubble Sort: checked!\n");
    else printf("\nBase Bubble Sort: check not passed!\n");
    double baseBubbleSortTime = now();
    printf("Base Bubble sort used %.3f ms\n", baseBubbleSortTime - baseStartTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    mergeSortPrimary(numArray, tempArray, 0, 9999);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nBase Merge Sort: checked!\n");
    else printf("\nBase Merge Sort: check not passed!\n");
    double baseMergetime = now();
    printf("Base Merge sort used %.3f ms\n", baseMergetime - baseBubbleSortTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    sectionSortPrimary(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nBase Section Sort: checked!\n");
    else printf("\nBase Section Sort: check not passed!\n");
    double baseSectiontime = now();
    printf("Base Section sort used %.3f ms\n", baseSectiontime - baseMergetime);
    double baseEndTime = now();
    printf("\nBase version ran in %.3f ms \n", baseEndTime - baseStartTime);
    /*------------------------- Base program to Neon -------------------------*/
    randomArrayPrimary(numArray, randSeed, 10000, 100000);
    bubbleSortNeon(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nNeon Bubble Sort: checked!\n");
    else printf("\nNeon Bubble Sort: check not passed!\n");
    double neonBubbleTime = now();
    printf("Neon Bubble sort used %.3f ms\n", neonBubbleTime - baseEndTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    mergeSortNeon(numArray, tempArray, 0, 9999);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nNeon Merge Sort: checked!\n");
    else printf("\nNeon Merge Sort: check not passed!\n");
    double neonMergeTime = now();
    printf("Neon Merge sort used %.3f ms\n", neonMergeTime - neonBubbleTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    sectionSortNeon(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nNeon Section Sort: checked!\n");
    else printf("\nNeon Section Sort: check not passed!\n");
    double neonEndTime = now();
    printf("Neon Section sort used %.3f ms\n", neonEndTime - neonMergeTime);
    printf("\nNeon version ran in %.3f ms\n", neonEndTime - baseEndTime);
    /*------------------------- Neon program to KML -------------------------*/
    randomArrayPrimary(numArray, randSeed, 10000, 100000);
    bubbleSortKML(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nKML Bubble Sort: checked!\n");
    else printf("\nKML Bubble Sort: check not passed!\n");
    double KMLBubbleTime = now();
    printf("KML Bubble sort used %.3f ms\n", KMLBubbleTime - neonEndTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    mergeSortKML(numArray, tempArray, 0, 9999);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nKML Merge Sort: checked!\n");
    else printf("\nKML Merge Sort: check not passed!\n");
    double KMLMergeTime = now();
    printf("KML Merge sort used %.3f ms\n", KMLMergeTime - KMLBubbleTime);
    randomArrayPrimary(numArray, randSeed, 10000, 10000);
    sectionSortKML(numArray, 10000);
    if(confirmSortedPrimary(numArray, 10000)) printf("\nKML Section Sort: checked!\n");
    else printf("\nKML Section Sort: check not passed!\n");
    double KMLEndTime = now();
    printf("KML Section sort used %.3f ms\n", KMLEndTime - KMLMergeTime);
    printf("\nKML version ran in %.3f ms\n", KMLEndTime - neonEndTime);
    /*------------------------- Main program end -------------------------*/
    double wholeEndTime = now();
    printf("\nWhole Program ran in %.3f ms\n", wholeEndTime - wholeStartTime);
    return 0;
}