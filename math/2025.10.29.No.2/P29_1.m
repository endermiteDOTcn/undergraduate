x = (-10:1:10);
y = (-10:1:10);
[X, Y] = meshgrid(x, y);
Z = (X .^ 2 + Y .^ 2) ./ 2;
index = find(Z < 1);
Z(index) = NaN
surf(X, Y, Z)