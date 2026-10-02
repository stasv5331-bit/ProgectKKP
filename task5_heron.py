"""Вычисление площади треугольника по формуле Герона."""

import math


def _read_positive_float(prompt: str) -> float: 
    """Считывает положительную длину стороны."""
    while True:
        try:
            value = float(input(prompt))
            if value > 0:
                return value
            print("Ошибка: длина стороны должна быть больше 0.")
        except ValueError:
            print("Ошибка: введите число еще раз.")


def solve() -> None:
    """Проверяет треугольник и вычисляет его площадь по формуле Герона."""
    side_a = _read_positive_float("Введите сторону a: ")  
    side_b = _read_positive_float("Введите сторону b: ")
    side_c = _read_positive_float("Введите сторону c: ")

    if not (
        side_a < side_b + side_c
        and side_b < side_a + side_c
        and side_c < side_a + side_b
    ):
        print("Ошибка: треугольник с такими сторонами не существует.")
        return

    # Формула Герона: p = (a+b+c)/2, S = sqrt(p*(p-a)*(p-b)*(p-c)).
    semiperimeter = (side_a + side_b + side_c) / 2
    area = math.sqrt(
        semiperimeter
        * (semiperimeter - side_a)
        * (semiperimeter - side_b)
        * (semiperimeter - side_c)
    )
    print(f"Площадь треугольника: {area:.2f}")


if __name__ == "__main__":
    solve()