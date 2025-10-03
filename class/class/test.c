#include <stdio.h>
#include <stdlib.h>
int main() {
   FILE *fp;
   char *buffer;
   int length;
   // 打开文件（以只读模式）
   fp = fopen("file.txt", "r");
   if (fp == NULL) {
       perror("无法打开文件");
       return -1;
   }
   // 移动到文件末尾以获取长度
   fseek(fp, 0, SEEK_END);
   length = ftell(fp);
   rewind(fp); // 返回到文件开头
   // 分配内存并读取内容
   buffer = (char *)malloc(length + 1);
   if (buffer == NULL) {
       perror("内存分配失败");
       fclose(fp);
       return -1;
   }
   fread(buffer, 1, length, fp);
   buffer[length] = '\0'; // 添加字符串结束符
   printf("文件内容: %s\n", buffer);
   // 清理资源
   free(buffer);
   fclose(fp);
   return 0;
}