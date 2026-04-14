M = randn(3);
[Q,~] = qr(M);
mat1 = Q;
mat2 = -Q;
x0 = randn(3,1);
n = 20;
xx1(:,1) = x0;
for k = 1:n
    xx1(:,k+1) = mat1 * xx1(:,k);
end
xx2(:,1) = x0;
for k = 1:n
    xx2(:,k+1) = mat2 * xx2(:,k);
end
plot3(xx1(1,:), xx1(2,:), xx1(3,:), 'r-o')
hold on
plot3(xx2(1,:), xx2(2,:), xx2(3,:), 'b-*')
grid on
xlabel('x')
ylabel('y')
zlabel('z')
legend('A1迭代', 'A2迭代')
title('两个迭代序列的空间轨迹')
