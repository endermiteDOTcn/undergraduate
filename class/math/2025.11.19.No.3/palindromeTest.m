function palindromeTest()
    palindromeCount = 0;
    noPalindromeCount = 0;
    for i = 1:10000
        [isPalindromeNum, convertTime] = numCaculate(i);
        if isPalindromeNum == true && convertTime == 6
            palindromeCount = palindromeCount + 1;
        end
        if(isPalindromeNum == false)
            noPalindromeCount = noPalindromeCount + 1;
        end
    end
    fprintf('重复六次能产生回文数的有%d个\n', palindromeCount);
    fprintf('不能产生的有%d个', noPalindromeCount);
end
function [isPalindromeNum, caculateTime] = numCaculate(num)
    caculateTime = 0;
    while caculateTime < 10000
        if isPalindrome(num)
            isPalindromeNum = true;
            return;
        end
        num = num + str2num(fliplr(num2str(num)));
        caculateTime = caculateTime + 1;
    end
    isPalindromeNum = false;
end
function returnNum = isPalindrome(num)
    numStr = num2str(num);
    returnNum = strcmp(numStr, fliplr(numStr));
end