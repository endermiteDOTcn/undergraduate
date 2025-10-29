#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
typedef struct dt {
    int id;
    int time;
    int pressure;
    int velocity;
    int distance;
    int warning;/*1->B, 2->Y, 3->O, 4->R*/
};
int main()
{
    int stationNum, i, firstLanding = -1, maxWarning = 0;
    char warningConvert[5] = {0, 'B', 'Y', 'O', 'R'};
    scanf("%d", &stationNum);
    struct dt *data = malloc(sizeof(struct dt) * (stationNum + 1));
    for(i = 1; i <= stationNum; i++) {
        scanf("%d %d %d %d %d", &data[i].id, &data[i].time, &data[i].pressure, &data[i].velocity, &data[i].distance);
        if(data[i].pressure <= 920) data[i].warning = 4;
        else if(data[i].pressure <= 945) data[i].warning = 3;
        else if(data[i].pressure <= 980) data[i].warning = 2;
        else data[i].warning = 1;
        if(firstLanding == -1 && data[i].distance <= 0) {
            firstLanding = i;
            data[i].warning = 4;
        }
        if(data[i].warning > maxWarning) maxWarning = data[i].warning;
    }
    for(i = 1; i <= stationNum; i++) {
        printf("%c", warningConvert[data[i].warning]);
        if(i != stationNum) printf(" ");
    }
    printf("\n%d\n%c", firstLanding, warningConvert[maxWarning]);
    return 0;
}