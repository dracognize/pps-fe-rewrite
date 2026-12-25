"""Optional parity check against the compiled, original PPS extension.

From the repository root, run:
    PYTHONPATH=../pps/build python3 tests/compare_pps.py

PPS_CLI can override build-cli/pps-cli. The original Eigen bindings use
NumPy when returning the design matrix. No Python packages are needed by
the new CLI. This compares numerical data, not the FTXUI presentation.
"""

import json
import math
import os
from pathlib import Path
import subprocess

import pps
from pps import detail as old


CLI = os.getenv("PPS_CLI", Path(__file__).resolve().parents[1] / "build-cli/pps-cli")
operations = set()
differences = set()
failures = set()
checks = 0


def solve(op, **params):
    operations.add(op)
    reply = subprocess.run(
        [CLI], input=json.dumps(dict(op=op, **params)) + "\n",
        text=True, capture_output=True, timeout=10, check=True,
    )
    data = json.loads(reply.stdout)
    if "error" in data:
        raise ValueError(f"{op} {params}: {data['error']}")
    return data["result"]


def close(a, b):
    if isinstance(b, (tuple, list)):
        return (isinstance(a, (tuple, list)) and len(a) == len(b)
                and all(close(x, y) for x, y in zip(a, b)))
    return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-10)


def compare(op, field, actual, legacy, *, analytic=None):
    """A known difference is acceptable only if an independent solution agrees."""
    global checks
    checks += 1
    expected = legacy if analytic is None else analytic
    matches = close(actual, legacy)
    if not matches:
        differences.add(op)
    if not close(actual, expected):
        failures.add(op)
        print(f"FAIL {op}.{field}: new {actual}, expected {expected}, old {legacy}")
    elif not matches:
        print(f"CORRECTED {op}.{field}: old {legacy}, new {actual}")


def interpolation():
    # PPS returns coefficients in x, t or u. The CLI always returns powers of x.
    methods = {
        "lagrange": old.Lagrange_polynomial,
        "newton_forward": old.Newton_general_forward_polynomial,
        "newton_backward": old.Newton_general_backward_polynomial,
        "newton_equal_forward": old.Newton_equidistant_forward_polynomial,
        "newton_equal_backward": old.Newton_equidistant_backward_polynomial,
        "gauss1": old.GaussI_polynomial,
        "gauss2": old.GaussII_polynomial,
        "stirling": old.Stirling_polynomial,
        "bessel": old.Bessel_polynomial,
    }
    for op, interpolate in methods.items():
        nodes, values = [2, 4, 6, 8, 10], [1, 2.8, 2.2, 3.6, 3.1]
        query = 6.75
        if op in ("lagrange", "newton_forward", "newton_backward"):
            nodes[2] = 5.5
            origin, h = 0, 1
        else:
            if op == "bessel":
                nodes.append(12)
                values.append(2.4)
            origin = {"newton_equal_forward": nodes[0], "newton_equal_backward": nodes[-1]}.get(
                op, (nodes[0] + nodes[-1]) / 2)
            h = nodes[1] - nodes[0]
        result = solve(op, nodes=nodes, values=values, x=query)
        poly = interpolate(nodes, values)
        compare(op, "value", result["value"], old.evaluate_polynomial((query - origin) / h, poly))
        # Expand ((x - origin) / h)^k by the binomial formula.
        coeffs = [
            math.fsum(poly[k] * math.comb(k, j) * (-origin)**(k-j) / h**k
                      for k in range(j, len(poly)))
            for j in range(len(poly))
        ]
        compare(op, "coefficients", result["coefficients"], coeffs)
        if h != 1:
            compare(op, "normalized", result["tables"][3]["rows"][-1][1:], poly.to_list())


def intervals():
    values = [1, 2.8, 2.2, 3.6, 3.1, 2.4]
    for op, nodes, x, select in [
        ("select", [0, 1, 4, 8, 10, 13], 9.5, old.select_interpolation_points),
        ("select_equal", [0, .1, .2, .3, .4, .5], .3, old.select_equidistant_interpolation_points),
    ]:
        a, b = select(nodes, values, x, 3)
        result = solve(op, nodes=nodes, values=values, x=x, count=3)
        compare(op, "nodes", result["nodes"], nodes[a:b+1])
        compare(op, "values", result["values"], values[a:b+1])

    nodes, values = [1, 2, 4, 5, 7, 9], [1, 2, 2, 1, 3, 4]
    for op, indices, args in [
        ("monotonic", old.find_monotonic_intervals(values), {}),
        ("isolating", old.find_isolating_intervals(values, 2.5), {"target": 2.5}),
    ]:
        result = solve(op, nodes=nodes, values=values, **args)
        compare(op, "intervals", result["intervals"], [[nodes[i], nodes[j]] for i, j in indices])

    for a, b, n in [(-1, 1, 5), (1, 5, 8)]:
        result = solve("chebyshev", lower=a, upper=b, count=n)
        compare("chebyshev", "nodes", result["nodes"], old.generate_chebyshev_nodes(a, b, n))


def inverse():
    nodes = [1, 2, 3, 4, 5]
    for method, kind in [("lagrange", pps.InterpolationMethod.Lagrange),
                         ("forward", pps.InterpolationMethod.NewtonForward),
                         ("backward", pps.InterpolationMethod.NewtonBackward)]:
        # Two roots, then a descending interval where the chosen three nodes matter.
        for values, target in [([6, 4, 2, 4, 6], 3.25), ([25, 16, 9, 4, 1], 7)]:
            result = solve("inverse", nodes=nodes, values=values, target=target, count=3, method=method)
            roots = old.inverse_interpolation(nodes, values, target, 3, kind)
            compare("inverse", f"{method}(y={target})", result["roots"], roots)

    # y = 2x - 17. The original iteration adds t*h to a y-coordinate.
    nodes, values = [10, 12, 14, 16, 18], [3, 7, 11, 15, 19]
    for target in (5, 18):
        result = solve("inverse_iteration", nodes=nodes, values=values, target=target, count=3, tolerance=1e-8)
        compare("inverse_iteration", f"roots(y={target})", result["roots"],
                old.inverse_iteration(nodes, values, target, 1e-8, 3), analytic=[(target + 17) / 2])


def splines():
    nodes, values = [0, 1, 2.5, 3, 4], [1, 2.8, 2.2, 3.6, 3.1]
    for op, spline, args in [
        ("spline_linear", old.find_linear_spline(nodes, values), {}),
        ("spline_quadratic", old.find_quadratic_spline(nodes, values, 1, 1, 0),
         dict(alpha=1, beta=1, gamma=0)),
    ]:
        result = solve(op, nodes=nodes, values=values, x=1.75, **args)
        compare(op, "value", result["value"], spline.value(1.75))
        # The legacy binding exposes evaluation, not the individual coefficients.
        compare(op, "curve", [y for x, y in result["curve"]], [spline.value(x) for x, y in result["curve"]])

    # The old cubic system reverses the interior slope difference. On [0,1]
    # this natural spline is (3x - x^3)/2, mirrored on [1,2].
    nodes, values = [0, 1, 2], [0, 1, 0]
    boundary = [[1, 0, 0, 0, 0], [0, 0, 0, 1, 0]]
    spline = old.find_cubic_spline(nodes, values, boundary)
    for x in (.5, 1.75):
        result = solve("spline_cubic", nodes=nodes, values=values, x=x, boundary=boundary)
        t = min(x, 2-x)
        compare("spline_cubic", f"value({x})", result["value"], spline.value(x), analytic=(3*t-t**3)/2)


def fitting():
    nodes, values = [0, 1, 2, 3, 4], [1, 2.8, 2.2, 3.6, 3.1]
    functions = {"1": lambda x: 1, "x": lambda x: x, "x^2": lambda x: x*x, "sin(x)": math.sin}
    for op, labels in [
        ("fit_linear", ["1", "x"]),
        ("fit_quadratic", ["1", "x", "x^2"]),
        ("fit", ["1", "x", "x^2"]),
        ("fit", ["1", "x", "sin(x)"]),
    ]:
        basis = [functions[key] for key in labels]
        weights = old.find_approximation_coefficients(nodes, values, basis)
        args = {"basis": labels} if op == "fit" else {}
        result = solve(op, nodes=nodes, values=values, x=2.5, **args)
        compare(op, "coefficients", result["coefficients"], weights)
        compare(op, "value", result["value"], sum(w*f(2.5) for w, f in zip(weights, basis)))
        for metric in ("sse", "mse", "rmse"):
            expected = getattr(old, "calculate_" + metric)(nodes, values, basis, weights)
            compare(op, metric, result[metric], expected)
        # Built-in models display columns in descending powers, unlike the API.
        shown = basis if op == "fit" else basis[::-1]
        phi = old.find_design_matrix(nodes, shown).tolist()
        augmented = [row + [y] for row, y in zip(phi, values)]
        normal = [[math.fsum(x*y for x, y in zip(col, rhs)) for rhs in zip(*augmented)]
                  for col in zip(*phi)]
        compare(op, "design", result["tables"][1]["rows"], augmented)
        compare(op, "normal", result["tables"][2]["rows"], normal)


def polynomials():
    a, x = [1, -2, 3, -4], 1.25
    compare("evaluate", "value", solve("evaluate", a=a, x=x)["value"], old.evaluate_polynomial(x, a))
    result = solve("derivative", a=a, x=x, order=2)
    compare("derivative", "value", result["value"], old.kth_derivative_value(x, a, 2))

    a = [1, -2, 3]
    for b in ([-1, 1], [-3, 2]):
        result = solve("divide", a=a, b=b)
        division = old.divide_by_linear(a, b)
        compare("divide", "coefficients", result["coefficients"], division.quotient.to_list())
        compare("divide", "remainder", result["remainder"], division.remainder)
        # Direct convolution also checks non-monic factors independently of PPS.
        product = [sum(u*v for i, u in enumerate(a) for j, v in enumerate(b) if i+j == k)
                   for k in range(len(a)+1)]
        compare("multiply", f"coefficients(b={b})", solve("multiply", a=a, b=b)["coefficients"],
                old.multiply_by_linear(a, b).to_list(), analytic=product)

    nodes = [-1, 0, 2, 3]
    poly = old.node_polynomial(nodes).to_list()
    for power in (1, 2):
        result = solve("node_polynomial", nodes=nodes, power=power)
        expanded = [0] * (power * len(nodes) + 1)
        expanded[::power] = poly
        compare("node_polynomial", f"coefficients(k={power})", result["coefficients"], expanded)


if __name__ == "__main__":
    for group in (interpolation, intervals, inverse, splines, fitting, polynomials):
        group()
    print(f"{checks} comparisons, {len(operations)} operations")
    print(f"Legacy agreement: {len(operations - differences)}/{len(operations)} operations")
    print(f"With analytic checks: {len(operations - failures)}/{len(operations)} operations")
    raise SystemExit(1 if failures or len(operations) != 27 else 0)
