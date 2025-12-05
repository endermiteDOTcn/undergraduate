x = -0.9:0.01:0.9;
y_true = log(1+x);
N_values = [2, 4, 6, 10];
figure;
plot(x, y_true, 'k', 'LineWidth', 2); hold on;
legend_entries = {'ln(1+x)'};

for N = N_values
    y_approx = zeros(size(x));
    for k = 1:N
        y_approx = y_approx + ((-1)^(k+1)) * (x.^k) / k;
    end
    plot(x, y_approx, 'LineWidth', 1.5);
    legend_entries{end+1} = sprintf('%d layer', N);
end

xlabel('x');
ylabel('y');
legend(legend_entries, 'Location', 'best');
grid on;
x0 = 1;
fprintf('ln(2) value(true) = %.10f\n', log(1+x0));
for N = N_values
    ln2_approx = 0;
    for k = 1:N
        ln2_approx = ln2_approx + ((-1)^(k+1)) * (x0^k) / k;
    end
    fprintf('%dlayer ln(2) = %.10f  deviation = %.2e\n', ...
        N, ln2_approx, abs(ln2_approx - log(2)));
end
