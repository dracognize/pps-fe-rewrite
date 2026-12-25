#include "common.hpp"
#include "domain/numeric.hpp"
#include "domain/validation.hpp"
#include "solvers.hpp"

#include "linear_system.hpp"

#include <algorithm>
#include <cmath>

namespace pps::algorithms {
namespace {
using Eigen::MatrixXd;
using Eigen::VectorXd;

VectorXd spline_derivatives(Table &system, SplineDegree degree, const Numbers &widths,
                            const Numbers &slopes, const Matrix &boundary) {
    const auto n = static_cast<Eigen::Index>(widths.size());
    MatrixXd matrix = MatrixXd::Zero(n + 1, n + 1);
    VectorXd rhs = VectorXd::Zero(n + 1);
    if (degree == SplineDegree::quadratic) {
        for (Eigen::Index i = 0; i < n; ++i) {
            matrix(i, i) = matrix(i, i + 1) = 1;
            rhs[i] = 2 * slopes[i];
        }
        matrix(n, 0) = boundary[0][0];
        matrix(n, n) = boundary[0][1];
        rhs[n] = boundary[0][2];
    } else {
        // Unknowns are the second derivatives at the knots. Match first
        // derivatives across interior knots, then append the two endpoint rows.
        for (Eigen::Index i = 0; i + 1 < n; ++i) {
            matrix(i, i) = widths[i] / 6;
            matrix(i, i + 1) = (widths[i] + widths[i + 1]) / 3;
            matrix(i, i + 2) = widths[i + 1] / 6;
            rhs[i] = clean_residual(slopes[i + 1] - slopes[i], slopes[i]);
        }
        for (Eigen::Index row = 0; row < 2; ++row) {
            // PPS order: S''(x0), S'(xn), S'(x0), S''(xn), rhs.
            const auto &weights = boundary[row];
            const auto index = n - 1 + row;
            matrix(index, 0) += weights[0] - widths.front() * weights[2] / 3;
            matrix(index, 1) -= widths.front() * weights[2] / 6;
            matrix(index, n - 1) += widths.back() * weights[1] / 6;
            matrix(index, n) += weights[3] + widths.back() * weights[1] / 3;
            rhs[index] = weights[4] - weights[2] * slopes.front() - weights[1] * slopes.back();
        }
    }
    Labels columns;
    for (Eigen::Index i = 0; i <= n; ++i)
        columns.push_back("m" + std::to_string(i));
    system = augmented(matrix, rhs, "[A | B]", std::move(columns));
    return solve_system(matrix, rhs, "Điều kiện biên không xác định duy nhất một spline.");
}

// Expand only for the derivation. Evaluate in local coordinates even when
// the global powers would overflow on a grid far from the origin.
Numbers expand_piece(const Numbers &piece, double origin) {
    Numbers expanded{piece.back()};
    for (auto i = piece.size() - 1; i > 0; --i) {
        expanded = multiply_linear(expanded, -origin, 1);
        expanded[0] = clean_residual(expanded[0] + piece[i - 1], piece[i - 1]);
    }
    if (!std::ranges::all_of(expanded, [](double c) { return std::isfinite(c); }))
        return {};
    return expanded;
}

} // namespace

Result spline(SplineDegree degree, const Samples &data, double query, const Matrix &boundary) {
    const auto &[nodes, values] = data;
    query = clamp_roundoff(nodes.front(), nodes.back(), query);
    require(query >= nodes.front() && query <= nodes.back(), "Giá trị x nằm ngoài miền spline.");
    const std::size_t count = data.size() - 1;
    Numbers widths(count), slopes(count);
    for (std::size_t i = 0; i < count; ++i) {
        widths[i] = nodes[i + 1] - nodes[i];
        slopes[i] = (values[i + 1] - values[i]) / widths[i];
    }
    const bool linear = degree == SplineDegree::linear;
    const bool cubic = degree == SplineDegree::cubic;
    Table system;
    const auto derivatives =
        linear ? VectorXd{} : spline_derivatives(system, degree, widths, slopes, boundary);
    Matrix pieces;
    Table table{"Hệ số theo t = x − xᵢ", {"xᵢ", "xᵢ₊₁", "1", "t"}, {}};
    if (!linear)
        table.columns.push_back("t²");
    if (cubic)
        table.columns.push_back("t³");
    for (std::size_t i = 0; i < count; ++i) {
        Numbers coefficients{values[i], slopes[i]};
        if (!linear) {
            const auto left = derivatives[i], right = derivatives[i + 1];
            if (cubic)
                coefficients = {values[i], clean_residual(slopes[i] - widths[i] * (2 * left + right) / 6,
                                                          slopes[i]),
                                left / 2, clean_residual(right - left, left) / (6 * widths[i])};
            else
                coefficients = {values[i], left, clean_residual(right - left, left) / (2 * widths[i])};
        }
        Numbers row{nodes[i], nodes[i + 1]};
        row.insert(row.end(), coefficients.begin(), coefficients.end());
        table.rows.push_back(std::move(row));
        pieces.push_back(std::move(coefficients));
    }
    const auto segment = [&](double x) {
        const auto upper = std::upper_bound(nodes.begin(), nodes.end(), x);
        return std::min(static_cast<std::size_t>(upper - nodes.begin()) - 1, count - 1);
    };
    const auto evaluate_at = [&](double x) {
        const auto index = segment(x);
        return horner(pieces[index], x - nodes[index]);
    };
    table.highlight_label = "Đoạn spline chứa điểm cần tính.";
    const auto index = segment(query);
    for (std::size_t column = 0; column < table.columns.size(); ++column)
        table.highlights.emplace_back(index, column);
    Result result;
    result.value = evaluate_at(query);
    result.curve = sample(nodes.front(), nodes.back(), evaluate_at);
    result.tables.push_back(std::move(table));
    if (!linear) {
        Table knots{"Đạo hàm tại mốc", {"xᵢ", cubic ? "S″(xᵢ)" : "S′(xᵢ)"}, {}};
        for (std::size_t i = 0; i < data.size(); ++i)
            knots.rows.push_back({nodes[i], derivatives[i]});
        result.tables.push_back(std::move(knots));
    }
    Table differences{"Nodes differences", {"xᵢ", "xᵢ₊₁", "hᵢ", "δᵢ"}, {}};
    for (std::size_t i = 0; i < count; ++i)
        differences.rows.push_back({nodes[i], nodes[i + 1], widths[i], slopes[i]});
    result.steps.push_back(
        {"Nodes differences", "hᵢ = xᵢ₊₁ − xᵢ, δᵢ = (yᵢ₊₁ − yᵢ)/hᵢ", result.tables.size()});
    result.tables.push_back(std::move(differences));
    if (!linear) {
        result.steps.push_back(
            {cubic ? "Cubic spline system [A | B]" : "Quadratic spline system [A | B]",
             cubic ? "hᵢ₋₁ mᵢ₋₁ + 2(hᵢ₋₁ + hᵢ)mᵢ + hᵢ mᵢ₊₁ = 6(δᵢ − δᵢ₋₁). Chia hai vế cho 6 rồi thêm "
                     "hai điều kiện biên."
                   : "mᵢ + mᵢ₊₁ = 2δᵢ. Hàng cuối là điều kiện biên αm₀ + βmₙ = γ.",
             result.tables.size()});
        result.tables.push_back(std::move(system));
        result.steps.push_back({cubic ? "Nodal second derivatives" : "Nodal derivatives",
                                cubic ? "AX = B, mᵢ = S″(xᵢ)" : "AX = B, mᵢ = S′(xᵢ)", 1});
    }
    result.steps.push_back({"Piecewise polynomials' coefficients",
                            linear ? "Sᵢ(t) = aᵢt + bᵢ\naᵢ = δᵢ, bᵢ = yᵢ"
                            : cubic
                                ? "Sᵢ(t) = aᵢt³ + bᵢt² + cᵢt + dᵢ\naᵢ = (mᵢ₊₁ − mᵢ)/(6hᵢ), bᵢ = mᵢ/2\n"
                                  "cᵢ = δᵢ − hᵢ(2mᵢ + mᵢ₊₁)/6, dᵢ = yᵢ"
                                : "Sᵢ(t) = aᵢt² + bᵢt + cᵢ\naᵢ = (mᵢ₊₁ − mᵢ)/(2hᵢ), bᵢ = mᵢ, cᵢ = yᵢ",
                            0});
    std::string functions = "t = x − xᵢ\n";
    for (std::size_t i = 0; i < count; ++i) {
        const auto &expanded = result.spline_expansion.emplace_back(expand_piece(pieces[i], nodes[i]));
        functions += std::format("S{}(t) = {}", i, fmt_poly(pieces[i], "t"));
        if (!expanded.empty())
            functions += " = " + fmt_poly(expanded);
        functions += std::format(",  {} ≤ x ≤ {}\n", fmt(nodes[i]), fmt(nodes[i + 1]));
    }
    result.steps.push_back({"S(x) = Sᵢ(x − xᵢ)", functions, std::nullopt, StepKind::spline_pieces});
    result.steps.push_back({"Thay giá trị",
                            std::format("S({}) = S{}({}) = {}", fmt(query), index,
                                        fmt(query - nodes[index]), fmt(*result.value)),
                            std::nullopt, StepKind::spline_evaluation});
    return result;
}

} // namespace pps::algorithms
