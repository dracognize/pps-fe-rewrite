#include "solve.hpp"
#include "algorithms/solvers.hpp"
#include "domain/numeric.hpp"
#include "domain/validation.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>
#include <utility>

namespace pps {
namespace {

void finite(double value) {
    require(std::isfinite(value), "Cần nhập số hữu hạn.");
}

void check_numbers(const Numbers &values, std::size_t minimum, std::size_t maximum) {
    check_size(values.size(), minimum, maximum);
    for (double value : values)
        finite(value);
}

void check_samples(const Samples &data, bool uniform = false) {
    const auto &x = data.nodes;
    check_numbers(x, 2, max_points);
    check_numbers(data.values, x.size(), x.size());
    for (std::size_t i = 1; i < x.size(); ++i)
        require(x[i] > x[i - 1], "Các mốc x phải tăng dần và không trùng nhau.");
    const double span = x.back() - x.front();
    require(std::isfinite(span), "Khoảng dữ liệu quá lớn.");
    if (!uniform)
        return;
    const double step = span / static_cast<double>(x.size() - 1);
    // Use PPS's tolerance, capped for grids much smaller than one unit.
    const double tolerance = std::min(1e-9 * step, zero_threshold * std::max(1.0, step));
    for (std::size_t i = 1; i < x.size(); ++i)
        require(std::abs((x[i] - x[i - 1]) - step) <= tolerance,
                "Phương pháp này cần các mốc x cách đều.");
}

double query_point(const Samples &data, std::optional<double> query) {
    const double x = query.value_or(std::midpoint(data.nodes.front(), data.nodes.back()));
    finite(x);
    return x;
}

void check_count(const Samples &data, std::size_t count) {
    require(count >= 2 && count <= data.size(), "Số mốc cần chọn phải từ 2 đến số mốc đã nhập.");
}

// Exhaustive visitor: adding a new command requires an explicit handler.
struct Solve {
    Result operator()(const Interpolate &cmd) const {
        check_samples(cmd.data, uses_uniform_grid(cmd.method));
        return algorithms::interpolate(cmd.method, cmd.data, query_point(cmd.data, cmd.query));
    }

    Result operator()(const SelectPoints &cmd) const {
        check_samples(cmd.data, cmd.uniform);
        check_count(cmd.data, cmd.count);
        finite(cmd.query);
        return algorithms::select_points(cmd.data, cmd.query, cmd.count, cmd.uniform);
    }

    Result operator()(const Ranges &cmd) const {
        check_samples(cmd.data);
        if (cmd.target)
            finite(*cmd.target);
        return algorithms::ranges(cmd.data, cmd.target);
    }

    Result operator()(const Inverse &cmd) const {
        const bool iterative = cmd.method == InverseMethod::inverse_iteration;
        require(iterative || cmd.method == InverseMethod::lagrange ||
                    cmd.method == InverseMethod::newton_forward ||
                    cmd.method == InverseMethod::newton_backward,
                "Phương pháp nội suy ngược không hợp lệ.");
        check_samples(cmd.data, iterative);
        check_count(cmd.data, cmd.count);
        finite(cmd.target);
        if (iterative) {
            finite(cmd.tolerance);
            require(cmd.tolerance > 0, "Sai số cho phép phải dương.");
        }
        return algorithms::inverse(cmd.data, cmd.target, cmd.count, cmd.method, cmd.tolerance);
    }

    Result operator()(const Chebyshev &cmd) const {
        finite(cmd.lower);
        finite(cmd.upper);
        require(cmd.count >= 1 && cmd.count <= max_chebyshev_nodes,
                "count phải là số nguyên từ 1 đến 256.");
        return algorithms::chebyshev(cmd.lower, cmd.upper, cmd.count);
    }

    Result operator()(const Fit &cmd) const {
        check_samples(cmd.data);
        check_basis_size(cmd.basis.size());
        for (const auto &expression : cmd.basis)
            check_expression(expression);
        return algorithms::fit(cmd.data, query_point(cmd.data, cmd.query), cmd.basis, cmd.descending_powers);
    }

    Result operator()(const Spline &cmd) const {
        check_samples(cmd.data);
        const auto &boundary = cmd.boundary;
        switch (cmd.degree) {
        case SplineDegree::linear:
            require(boundary.empty(), "Spline bậc một không cần điều kiện biên.");
            break;
        case SplineDegree::quadratic:
            require(boundary.size() == 1, "Cần một điều kiện biên cho spline bậc hai.");
            check_numbers(boundary.front(), 3, 3);
            break;
        case SplineDegree::cubic:
            require(boundary.size() == 2, "Điều kiện biên cần 2 hàng, mỗi hàng 5 số.");
            for (const auto &row : boundary)
                check_numbers(row, 5, 5);
            break;
        default:
            throw std::invalid_argument("Bậc spline không hợp lệ.");
        }
        return algorithms::spline(cmd.degree, cmd.data, query_point(cmd.data, cmd.query), boundary);
    }

    Result operator()(Evaluate &&cmd) const {
        check_numbers(cmd.coefficients, 1, max_coefficients);
        finite(cmd.query);
        require(cmd.order.value_or(0) <= max_coefficients, "Bậc đạo hàm quá lớn.");
        return algorithms::evaluate(std::move(cmd.coefficients), cmd.query, cmd.order);
    }

    Result operator()(Factor &&cmd) const {
        check_numbers(cmd.coefficients, 1, max_coefficients);
        check_numbers(cmd.factor, 2, 2);
        require(cmd.operation == FactorOperation::divide || cmd.operation == FactorOperation::multiply,
                "Phép toán đa thức không hợp lệ.");
        return algorithms::factor(cmd.operation, std::move(cmd.coefficients), cmd.factor);
    }

    Result operator()(const NodePolynomial &cmd) const {
        check_numbers(cmd.nodes, 1, max_points);
        require(cmd.power >= 1 && cmd.power <= max_node_power, "power phải là số nguyên từ 1 đến 16.");
        return algorithms::node_polynomial(cmd.nodes, cmd.power, cmd.variable);
    }
};

} // namespace

Result execute(Command command) {
    auto result = std::visit(Solve{}, std::move(command));
    validate_result(result);
    return result;
}

} // namespace pps
