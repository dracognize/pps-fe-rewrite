#include "common.hpp"
#include "domain/numeric.hpp"
#include "domain/validation.hpp"
#include "solvers.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>

namespace pps::algorithms {
namespace {

void add_scaled(Numbers &coefficients, const Numbers &basis, double scale) {
    for (std::size_t j = 0; j < basis.size(); ++j)
        coefficients[j] = clean_residual(std::fma(basis[j], scale, coefficients[j]), coefficients[j]);
}

Table basis_table(std::string title, std::size_t degree) {
    Table table{std::move(title), {"i"}, {}};
    for (std::size_t i = 0; i <= degree; ++i)
        table.columns.push_back("a" + std::to_string(i));
    return table;
}

void append_basis(Table &table, const Numbers &basis) {
    Numbers row{static_cast<double>(table.rows.size())};
    row.insert(row.end(), basis.begin(), basis.end());
    table.rows.push_back(std::move(row));
}

Result lagrange(const Samples &data, double query) {
    const auto &[nodes, values] = data;
    Result result;
    result.coefficients.resize(data.size());
    auto node_products = basis_table("Hệ số đa thức nút", data.size());
    auto bases = basis_table("Hệ số đa thức cơ sở", data.size() - 1);
    bases.columns.insert(bases.columns.begin() + 1, "xᵢ");
    Numbers product{1};
    append_basis(node_products, product);
    Table table{"Cơ sở Lagrange", {"xᵢ", "yᵢ", "Dᵢ", "yᵢ / Dᵢ", "1 / ω′(xᵢ)", "Lᵢ(x)", "yᵢ Lᵢ(x)"}, {}};
    table.highlight_label = "Hệ số nhân với đa thức cơ sở.";
    Numbers weights(data.size());
    for (std::size_t i = 0; i < data.size(); ++i) {
        product = multiply_linear(product, -nodes[i], 1);
        append_basis(node_products, product);
        Numbers basis{1};
        double denominator = 1, cardinal = 1;
        for (std::size_t j = 0; j < data.size(); ++j) {
            if (j == i)
                continue;
            denominator *= nodes[i] - nodes[j];
            cardinal *= (query - nodes[j]) / (nodes[i] - nodes[j]);
            basis = multiply_linear(basis, -nodes[j], 1);
        }
        require(denominator != 0 && std::isfinite(denominator),
                "Mốc không đủ ổn định để tính trọng số Lagrange.");
        weights[i] = 1 / denominator;
        add_scaled(result.coefficients, basis, values[i] * weights[i]);
        append_basis(bases, basis);
        bases.rows.back().insert(bases.rows.back().begin() + 1, nodes[i]);
        table.rows.push_back({nodes[i], values[i], denominator, values[i] * weights[i], weights[i],
                              cardinal, values[i] * cardinal});
        table.highlights.emplace_back(i, 3); // yᵢ / Dᵢ multiplies the basis polynomial.
    }

    // Barycentric evaluation avoids cancellation in the expanded coefficients.
    const auto evaluate_at = [&](double x) {
        const auto [low, high] = std::minmax(nodes.front(), nodes.back());
        if (x < low || x > high)
            return horner(result.coefficients, x);
        long double numerator{}, denominator{};
        for (std::size_t i = 0; i < data.size(); ++i) {
            if (x == nodes[i])
                return values[i];
            const auto term = static_cast<long double>(weights[i]) / (x - nodes[i]);
            numerator += term * values[i];
            denominator += term;
        }
        return static_cast<double>(numerator / denominator);
    };
    result.tables.push_back(std::move(node_products));
    result.tables.push_back(std::move(bases));
    result.tables.push_back(std::move(table));
    result.value = evaluate_at(query);
    result.curve = sample(nodes.front(), nodes.back(), evaluate_at);
    result.steps = {
        {"Node polynomials' coefficients",
         "w₀(x) = 1, wᵢ₊₁(x) = (x − xᵢ)wᵢ(x). Đọc hệ số từ bậc 0 trở lên.\nω(x) = " + fmt_poly(product), 0},
        {"Basis polynomials' coefficients", "Cᵢ(x) = ω(x) / (x − xᵢ) = ∏ⱼ≠ᵢ(x − xⱼ).", 1},
        {"Barycentrics' coefficients",
         "Dᵢ = Cᵢ(xᵢ) = ∏ⱼ≠ᵢ(xᵢ − xⱼ), Lᵢ(x) = Cᵢ(x) / Dᵢ. Thay x = " + fmt(query) + " vào từng Lᵢ.", 2},
        {"Lagrange interpolated polynomials",
         "L(x) = ∑ᵢ (yᵢ / Dᵢ) Cᵢ(x) = " + fmt_poly(result.coefficients) + "\nL(" + fmt(query) +
             ") = " + fmt(*result.value)}};
    return result;
}

Table differences(const Samples &data, bool uniform) {
    Table table{uniform ? "Bảng sai phân" : "Bảng tỷ sai phân", {"xᵢ", "yᵢ"}, {}};
    for (std::size_t i = 0; i < data.size(); ++i)
        table.rows.push_back({data.nodes[i], data.values[i]});
    for (std::size_t order = 1; order < data.size(); ++order) {
        table.columns.push_back((uniform ? "Δ" : "f[") + std::to_string(order) + (uniform ? "" : "]"));
        for (std::size_t i = 0; i + order < data.size(); ++i) {
            const double difference = table.rows[i + 1][order] - table.rows[i][order];
            const double denominator = uniform ? 1 : data.nodes[i + order] - data.nodes[i];
            const double value = difference / denominator;
            table.rows[i].push_back(clean_residual(value, table.rows[i][order] / denominator));
        }
    }
    return table;
}

// Nested Newton form. A contiguous run of k+1 nodes always uses the same
// divided difference independent of the order in which it was traversed.
struct Expansion {
    Numbers anchors;
    Numbers weights;
    std::vector<std::size_t> difference_rows;

    double evaluate(double x) const {
        double value = weights.back();
        for (std::size_t i = weights.size() - 1; i > 0; --i)
            value = std::fma(value, x - anchors[i - 1], weights[i - 1]);
        return value;
    }

    Numbers expand() const {
        Numbers coefficients{weights.back()};
        for (std::size_t i = weights.size() - 1; i > 0; --i) {
            coefficients = multiply_linear(coefficients, -anchors[i - 1], 1);
            coefficients[0] = clean_residual(coefficients[0] + weights[i - 1], weights[i - 1]);
        }
        return coefficients;
    }
};

Expansion expansion(Interpolation method, const Numbers &nodes, const Matrix &rows, bool uniform) {
    using enum Interpolation;
    const bool forward = method == newton_forward || method == newton_equal_forward;
    const bool backward = method == newton_backward || method == newton_equal_backward;
    const bool right_first = method == gauss1;
    // For even counts the two paths start at the two innermost nodes.
    const auto center = right_first ? (nodes.size() - 1) / 2 : nodes.size() / 2;
    std::size_t left = forward ? 0 : backward ? nodes.size() - 1 : center;
    auto right = left;
    Expansion form{{nodes[left]}, {rows[left][1]}, {left}};
    const double step = nodes[1] - nodes[0];
    long double denominator = 1;
    for (std::size_t k = 1; k < nodes.size(); ++k) {
        const bool take_right = forward || (!backward && ((k % 2 == 1) == right_first));
        const auto next = take_right ? ++right : --left;
        if (uniform)
            denominator *= static_cast<long double>(step) * k;
        require(std::isfinite(denominator) && denominator != 0, "Bước lưới không phù hợp với bậc nội suy.");
        form.anchors.push_back(nodes[next]);
        form.difference_rows.push_back(left);
        form.weights.push_back(static_cast<double>(rows[left][k + 1] / denominator));
    }
    return form;
}

std::string coefficient_rule(Interpolation method) {
    using enum Interpolation;
    switch (method) {
    case newton_forward:
        return "cᵢ = f[x₀,…,xᵢ]. Đọc hàng đầu tiên của bảng tỷ sai phân.";
    case newton_backward:
        return "cᵢ = f[xₙ₋ᵢ,…,xₙ]. Mỗi tỷ sai phân kết thúc tại xₙ, bắt đầu với c₀ = yₙ.";
    case newton_equal_forward:
        return "cᵢ = Δⁱy₀, bắt đầu từ y₀, ghép mốc từ trái sang phải.";
    case newton_equal_backward:
        return "cᵢ = ∇ⁱyₙ = Δⁱyₙ₋ᵢ, bắt đầu từ yₙ, ghép mốc từ phải sang trái.";
    case gauss1:
        return "Gauss I, với n là chỉ số giữa. c₂ₖ = Δ²ᵏy[n−k], c₂ₖ₊₁ = Δ²ᵏ⁺¹y[n−k].";
    case gauss2:
        return "Gauss II, với n là chỉ số giữa. c₂ₖ = Δ²ᵏy[n−k], c₂ₖ₊₁ = Δ²ᵏ⁺¹y[n−k−1].";
    case stirling:
        return "Stirling, với n là chỉ số giữa. c₂ₖ = Δ²ᵏy[n−k]. Với bậc lẻ, lấy trung bình hai sai "
               "phân bậc 2k+1 tại n−k−1 và n−k.";
    case bessel:
        return "Bessel, với hai mốc giữa n−1 và n. c₂ₖ₊₁ = Δ²ᵏ⁺¹y[n−1−k]. Với bậc chẵn, lấy trung bình "
               "hai sai phân bậc 2k tại n−1−k và n−k.";
    default:
        throw std::logic_error("Phương pháp nội suy không hợp lệ.");
    }
}

// In the classroom form the paired Gauss terms share one symmetric product.
// Build that product directly to show t or u before converting back to x.
void explain(Result &result, Interpolation method, const Expansion &form, const Numbers &nodes,
             double query, bool uniform) {
    using enum Interpolation;
    auto &differences = result.tables.front();
    const auto &rows = differences.rows;
    const bool paired = method == stirling || method == bessel;
    differences.highlight_label = paired ? "Lấy trung bình khi có hai ô được đánh dấu cùng cột."
                                         : "Các giá trị dùng làm hệ số cᵢ, đọc từ trái sang phải.";
    const double h = nodes[1] - nodes[0];
    const std::string variable = method == bessel ? "u" : uniform ? "t" : "x";
    const double shift = method == bessel ? 0.5 : 0;
    const bool backward = method == newton_backward || method == newton_equal_backward;
    differences.backward_differences = backward;
    auto products = basis_table("Hệ số đa thức nút", paired ? nodes.size() / 2 - 1 : nodes.size() - 1);
    if (paired)
        for (std::size_t i = 1; i < products.columns.size(); ++i)
            products.columns[i] = variable + "^" + std::to_string(2 * (i - 1));
    Table partial = basis_table("Hệ số sau mỗi lần cộng", nodes.size() - 1);
    Table terms{"Thứ tự ghép mốc và hệ số Newton", {"i", "Mốc", "cᵢ"}, {}};
    if (uniform)
        terms.columns.push_back("cᵢ / i!");
    if (paired) {
        terms.title = "Hệ số nội suy trung tâm";
        terms.columns[1] = "Hàng Δ đầu";
        products.columns[0] = "k";
    } else if (uniform)
        terms.columns.push_back("tᵢ");
    Numbers polynomial(nodes.size()), basis{1};
    double factorial = 1;
    for (std::size_t i = 0; i < nodes.size(); ++i) {
        // A symmetric coefficient may consume two neighboring differences.
        const auto left = paired ? (nodes.size() - 1 - i) / 2 : form.difference_rows[i];
        differences.highlights.emplace_back(left, i + 1);
        double coefficient = rows[left][i + 1];
        if (paired && ((i % 2 == 1) == (method == stirling))) {
            differences.highlights.emplace_back(left + 1, i + 1);
            coefficient = std::midpoint(coefficient, rows[left + 1][i + 1]);
        }
        Numbers row{static_cast<double>(i), paired ? static_cast<double>(left) : form.anchors[i],
                    coefficient};
        const double anchor = uniform ? std::round((form.anchors[i] - form.anchors.front()) / h)
                                      : form.anchors[i];
        if (uniform) {
            if (i > 0)
                factorial *= static_cast<double>(i);
            row.push_back(coefficient / factorial);
            if (!paired)
                row.push_back(anchor);
        }
        terms.rows.push_back(std::move(row));
        // Stirling pairs t Wₖ(t²) with t² Wₖ(t²), Bessel pairs Wₖ(u²)
        // with u Wₖ(u²). Store Wₖ only once, in powers of its argument.
        if (paired) {
            const bool first_in_pair = (i % 2 == 1) == (method == stirling);
            if (first_in_pair) {
                const auto k = products.rows.size();
                if (k > 0) {
                    const double root = static_cast<double>(k) - shift;
                    basis = multiply_linear(basis, -root * root, 1);
                }
                append_basis(products, basis);
            }
            const auto offset = i % 2 == 1 ? 1u : method == stirling && i > 0 ? 2u : 0u;
            Numbers term(i + 1);
            for (std::size_t j = 0; j < basis.size(); ++j)
                term[2 * j + offset] = basis[j];
            add_scaled(polynomial, term, coefficient / factorial);
        } else {
            append_basis(products, basis);
            add_scaled(polynomial, basis, coefficient / factorial);
            if (i + 1 < nodes.size())
                basis = multiply_linear(basis, -anchor, 1);
        }
        append_basis(partial, Numbers(polynomial.begin(), polynomial.begin() + i + 1));
    }
    const std::string difference_rule =
        method == newton_equal_backward
            ? "∇⁰yⱼ = yⱼ. ∇ⁱyⱼ = ∇ⁱ⁻¹yⱼ − ∇ⁱ⁻¹yⱼ₋₁ = Δⁱyⱼ₋ᵢ."
        : method == newton_backward
            ? "f[j,0] = yⱼ. Với j là chỉ số cuối, f[j,i] = (f[j,i−1] − f[j−1,i−1]) / (xⱼ − xⱼ₋ᵢ)."
        : uniform ? "Δ⁰yⱼ = yⱼ. Lấy hiệu hai hàng liên tiếp, Δⁱyⱼ = Δⁱ⁻¹yⱼ₊₁ − Δⁱ⁻¹yⱼ."
                  : "f[j,0] = yⱼ. Tính lần lượt f[j,i] = (f[j+1,i−1] − f[j,i−1]) / (xⱼ₊ᵢ − xⱼ).";
    result.steps.push_back(
        {uniform ? "Finite differences table" : "Divided differences table", difference_rule, 0});
    result.steps.push_back({method == newton_equal_backward ? "Backward coefficients"
                            : uniform                       ? "Forward coefficients"
                            : method == newton_forward      ? "Newton forward coefficients"
                                                            : "Newton backward coefficients",
                            coefficient_rule(method), 1});
    result.tables.push_back(std::move(terms));
    std::string rule = "w₀ = 1. ";
    if (method == stirling)
        rule += "wₖ₊₁(t²) = (t² − (k + 1)²) wₖ(t²). Hệ số của các bậc lẻ bằng 0.";
    else if (method == bessel)
        rule += "wₖ₊₁(u²) = (u² − (k + ½)²) wₖ(u²). Hệ số của các bậc lẻ bằng 0.";
    else if (uniform)
        rule += "Đổi từng mốc thành tᵢ = (xᵢ − x gốc) / h theo thứ tự ghép. wᵢ₊₁(t) = (t − tᵢ) wᵢ(t).";
    else
        rule += backward ? "wᵢ₊₁(x) = (x − xₙ₋ᵢ) wᵢ(x)." : "wᵢ₊₁(x) = (x − xᵢ) wᵢ(x).";
    result.steps.push_back(
        {"Node polynomials' coefficients", rule + " Mỗi hàng ghi hệ số từ bậc 0 trở lên.", 2});
    result.tables.push_back(std::move(products));
    const std::string sum =
        method == stirling
            ? "c₀ + ∑ₖ [c₂ₖ₊₁ t / (2k+1)! + c₂ₖ₊₂ t² / (2k+2)!] wₖ(t²)"
        : method == bessel
            ? "∑ₖ [c₂ₖ / (2k)! + c₂ₖ₊₁ u / (2k+1)!] wₖ(u²)"
        : uniform ? "∑ᵢ (cᵢ / i!) wᵢ(t)"
                  : "∑ᵢ cᵢ wᵢ(x)";
    result.steps.push_back({"Cộng các đa thức thành phần",
                            std::string(paired ? "Ghép từng cặp hệ số. " : "") +
                                "Mỗi hàng i cộng thêm số hạng chứa cᵢ. Cột aⱼ là hệ số của " +
                                variable + "^j sau phép cộng.",
                            result.tables.size()});
    result.tables.push_back(std::move(partial));
    if (uniform) {
        result.steps.push_back({method == bessel     ? "Bessel interpolated polynomials"
                                : method == stirling ? "Stirling interpolated polynomials"
                                : method == gauss1   ? "Gauss I interpolated polynomials"
                                : method == gauss2   ? "Gauss II interpolated polynomials"
                                                     : "Newton interpolated polynomials",
                                std::string(method == bessel ? "P(x gốc + (u + ½)h)" : "P(x gốc + th)") +
                                    " = Q(" + variable + ") = " + sum +
                                    (paired ? ", k = 0, …, " + std::to_string(nodes.size() / 2 - 1) : "") +
                                    "\nQ(" + variable + ") = " + fmt_poly(polynomial, variable)});
        result.steps.push_back({"Interpolation parameter",
                                "h = " + fmt(h) + ", x gốc = " + fmt(form.anchors.front()) + "\n" +
                                    variable + " = (" + fmt(query) + " − (" + fmt(form.anchors.front()) +
                                    ")) / " + fmt(h) + (method == bessel ? " − 0.5" : "") + " = " +
                                    fmt((query - form.anchors.front()) / h - shift)});
    }
    result.steps.push_back({uniform ? "Đổi về biến x" : "Newton interpolated polynomials",
                            (uniform ? "P(x) = " : "P(x) = " + sum + " = ") +
                                fmt_poly(result.coefficients) + "\nP(" + fmt(query) +
                                ") = " + fmt(*result.value)});
}

} // namespace

Result interpolate(Interpolation method, const Samples &data, double query) {
    using enum Interpolation;
    if (method == Interpolation::lagrange)
        return pps::algorithms::lagrange(data, query);
    if (method == gauss1 || method == gauss2 || method == stirling)
        require(data.size() % 2 == 1, "Gauss và Stirling cần số mốc lẻ.");
    if (method == bessel)
        require(data.size() % 2 == 0, "Bessel cần số mốc chẵn.");

    const bool uniform = uses_uniform_grid(method);
    auto table = differences(data, uniform);
    const bool averaged = method == stirling || method == bessel;
    // Averaging the two symmetric central expansions gives Stirling on an
    // odd grid and Bessel on an even grid, including the final odd term.
    const auto first = expansion(averaged ? gauss1 : method, data.nodes, table.rows, uniform);
    const auto second = averaged ? expansion(gauss2, data.nodes, table.rows, true) : Expansion{};
    Result result;
    result.coefficients = first.expand();
    if (averaged) {
        const auto paired = second.expand();
        for (std::size_t i = 0; i < paired.size(); ++i)
            result.coefficients[i] = std::midpoint(result.coefficients[i], paired[i]);
    }
    const auto evaluate_at = [&](double x) {
        // Inverse interpolation keeps decreasing branches in their original order.
        const auto node = std::ranges::find(data.nodes, x);
        if (node != data.nodes.end())
            return data.values[node - data.nodes.begin()];
        const auto value = first.evaluate(x);
        return averaged ? std::midpoint(value, second.evaluate(x)) : value;
    };
    result.value = evaluate_at(query);
    result.curve = sample(data.nodes.front(), data.nodes.back(), evaluate_at);
    result.tables.push_back(std::move(table));
    explain(result, method, first, data.nodes, query, uniform);
    return result;
}

} // namespace pps::algorithms
