[Q, ~] = qr(rand(3));
A1 = Q;
A2 = -A1;
x0 = rand(3,1);
N = 50;
X1 = zeros(3, N+1);
X2 = zeros(3, N+1);
X1(:,1) = x0;
X2(:,1) = x0;
for k = 1:N
    X1(:,k+1) = A1 * X1(:,k);
    X2(:,k+1) = A2 * X2(:,k);
end
figure; hold on; grid on; axis equal;
plot3(X1(1,:), X1(2,:), X1(3,:), 'b-o', 'DisplayName', 'A1*x_k');
plot3(X2(1,:), X2(2,:), X2(3,:), 'r-*', 'DisplayName', 'A2*x_k');
xlabel('x'); ylabel('y'); zlabel('z');
legend show;
