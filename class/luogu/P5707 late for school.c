#include <stdio.h>
#include <math.h>
int main()
{
    int hour, min, timeNeeded;
    double s, v, timeTotal;
    scanf("%lf %lf", &s, &v);
    timeTotal = ceil(s/v) + 10;
    timeNeeded = (int)timeTotal;
    //printf("%d\n", timeNeeded);
    if(timeNeeded < 480)  {hour = (8 - (int)(ceil(timeTotal / 60))); min = 60 - (timeNeeded % 60);}
    else if(timeNeeded == 480) {hour = 0; min = 0;}
    else {timeNeeded -= 480; timeTotal -= 480; hour = (24 - (int)(ceil(timeTotal / 60))); min = 60 - (timeNeeded % 60);}
    if(min == 60)   min = 0;
    if(hour < 10)  printf("0");
    printf("%d:", hour);
    if(min < 10)    printf("0");
    printf("%d", min);
    return 0;
}
