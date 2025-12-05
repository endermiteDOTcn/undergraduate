clc; clear; close all;
f = @(x) cos(x).*exp(2*sin(x)) - sin(x).*exp(2*cos(x));
x = linspace(-10, 10, 5000);
y = f(x);
figure;
plot(x, y, 'LineWidth', 1.5);
grid on;
xlabel('x'); ylabel('f(x)');
title('f(x) = cos(x) e^{2sin(x)} - sin(x) e^{2cos(x)}');
zero_idx = find(y(1:end-1).*y(2:end) < 0);
zero_points = zeros(size(zero_idx));
for i = 1:length(zero_idx)
    zero_points(i) = fzero(f, x(zero_idx(i)));
end
fprintf('零点个数: %d\n', length(zero_points));
df = @(x) -sin(x).*exp(2*sin(x)) + cos(x).*exp(2*sin(x))*2*cos(x) - cos(x).*exp(2*cos(x)) - sin(x).*exp(2*cos(x))*(-2*sin(x));
df_num = diff(y)./diff(x);
extrema_idx = find(df_num(1:end-1).*df_num(2:end) < 0);
extrema_points = zeros(size(extrema_idx));
fprintf("\n极值点: ");
for i = 1:length(extrema_idx)
    extrema_points(i) = fzero(@(t) (f(t+1e-5)-f(t-1e-5))/(2e-5), x(extrema_idx(i)));
    fprintf('%.2f ', extrema_points(i));
end
fprintf('极值点个数: %d\n', length(extrema_points));
[~, locs] = findpeaks(y, x);
periods = diff(locs);
period_est = mean(periods);
fprintf('估计周期: %.4f\n', period_est);
fprintf('与 2*pi 的误差: %.4f\n', abs(period_est - 2*pi));
