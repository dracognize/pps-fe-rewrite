#include "common.hpp"
#include "domain/numeric.hpp"
#include "domain/validation.hpp"
#include "solvers.hpp"

#include <algorithm>
#include <cmath>

namespace pps::algorithms {

double horner(const Numbers &coefficients, double x) {
    double value{};
    for (auto term = coefficients.rbegin(); term != coefficients.rend(); ++term)
        value = std::fma(value, x, *term);
    return value;
}

Numbers multiply_linear(const Numbers &coefficients, double constant, double slope) {
    Numbers product(coefficients.size() + 1);
    for (std::size_t i = 0; i < coefficients.size(); ++i) {
        product[i] += constant * coefficients[i];
        product[i + 1] = slope * coefficients[i];
    }
    return product;
}

namespace {
void finish_polynomial(Result &result, Numbers coefficients, double query) {
    const double radius = std::max(2.0, std::abs(query));
    // The optional graph can overflow far from a valid Horner query.
    result.curve = sample(-radius, radius, [&](double x) { return horner(coefficients, x); });
    if (std::ranges::any_of(result.curve, [](Pair point) { return !std::isfinite(point[1]); }))
        result.curve.clear();
    result.coefficients = std::move(coefficients);
}

} // namespace

Result evaluate(Numbers coefficients, double query, std::optional<std::size_t> derivative_order) {
    const auto order = derivative_order.value_or(0);
    Result result;
    Table table{"Sơ đồ Horner", {"Bậc", "Hệ số", "Tích lũy"}, {}};
    result.steps.push_back(
        {"P(x) = " + fmt_poly(coefficients), "x = " + fmt(query) + ", k = " + std::to_string(order)});
    if (derivative_order) {
        Table history{"Horner", {"k"}, {}};
        history.highlight_label = "Số dư sau mỗi lần chia.";
        Numbers initial{0};
        for (auto i = coefficients.size(); i-- > 0;) {
            history.columns.push_back("a" + std::to_string(i));
            initial.push_back(coefficients[i]);
        }
        history.columns.push_back("R");
        history.rows.push_back(std::move(initial));
        auto quotient = coefficients;
        std::string derivatives;
        for (std::size_t k = 0; k <= order && !quotient.empty(); ++k) {
            // The first row holds P. Each following row holds its quotient
            // in descending powers and its remainder in the last column.
            Numbers row(k + 2, 0);
            row[0] = static_cast<double>(k + 1);
            double carry{};
            for (auto i = quotient.size(); i-- > 0;) {
                carry = std::fma(carry, query, quotient[i]);
                if (i == 0 && k == 0)
                    carry = clean_residual(carry, quotient[i]);
                quotient[i] = carry;
                row.push_back(carry);
            }
            history.highlights.emplace_back(history.rows.size(), row.size() - 1);
            history.rows.push_back(std::move(row));
            long double derivative = carry;
            for (std::size_t factor = 2; factor <= k; ++factor)
                derivative *= factor;
            derivatives += std::format("k = {}\nP_{}({}) = {}\nP^({})({}) = {}! × ({}) = {:.12g}\n",
                                       k, quotient.size() - 1, fmt(query), fmt(carry), k, fmt(query), k,
                                       fmt(carry), derivative);
            quotient.erase(quotient.begin());
        }
        result.steps.push_back({"Chia liên tiếp cho x − (" + fmt(query) + ")",
                                "Dòng 0 là hệ số của P. Dòng k + 1 ghi thương và số dư "
                                "R = P^(k)(x₀) / k! tại x₀ = " + fmt(query) + ".", 0});
        if (order >= coefficients.size())
            derivatives += std::format("k ≥ {}\nk > deg(P), so P^(k)({}) = 0", coefficients.size(), fmt(query));
        result.steps.push_back({"P^(k)(x₀) = k! × Pₙ₋ₖ(x₀)", derivatives});
        result.tables.push_back(std::move(history));
    }
    if (order >= coefficients.size())
        coefficients = {0};
    for (std::size_t k = 0; k < order && coefficients.size() > 1; ++k) {
        for (std::size_t i = 1; i < coefficients.size(); ++i)
            coefficients[i - 1] = static_cast<double>(i) * coefficients[i];
        coefficients.pop_back();
    }
    double value{};
    for (std::size_t i = coefficients.size(); i-- > 0;) {
        value = std::fma(value, query, coefficients[i]);
        if (i == 0)
            value = clean_residual(value, coefficients[i]);
        table.rows.push_back({static_cast<double>(i), coefficients[i], value});
    }
    table.highlight_label = "Giá trị tích lũy cuối cùng.";
    table.highlights.emplace_back(table.rows.size() - 1, 2);
    result.value = value;
    result.steps.push_back(
        {"Sơ đồ Horner",
         (order ? "P^(" + std::to_string(order) + ")(x) = " + fmt_poly(coefficients) + "\n" : "") +
             "Hạ hệ số cao nhất. Theo bậc giảm dần, tính bᵢ = aᵢ + (" + fmt(query) + ") bᵢ₊₁.",
         result.tables.size()});
    result.steps.push_back({"Giá trị tại x₀", (order ? "P^(" + std::to_string(order) + ")" : "P") + "(" +
                                                  fmt(query) + ") = " + fmt(value)});

    result.tables.push_back(std::move(table));
    finish_polynomial(result, std::move(coefficients), query);
    return result;
}

Result factor(FactorOperation operation, Numbers coefficients, const Numbers &factor) {
    Result result;
    Table table;
    const double constant = factor[0], slope = factor[1];
    require(slope != 0, "Hệ số bậc nhất của B phải khác 0.");
    result.steps.push_back({"A(x) = " + fmt_poly(coefficients), "B(x) = " + fmt_poly(factor)});
    if (operation == FactorOperation::divide) {
        result.steps.push_back({"A(x) = B(x) * Q(x) + R",
                                "Chia hệ số cao nhất cho " + fmt(slope) +
                                    ". Lấy hệ số kế tiếp trừ tích của thương vừa tìm và (" + fmt(constant) +
                                    ").",
                                0});
        table = {"Chia đa thức", {"Bậc thương", "Hệ số thương"}, {}};
        const double original_constant = coefficients.front();
        for (std::size_t i = coefficients.size() - 1; i > 0; --i) {
            coefficients[i] /= slope;
            coefficients[i - 1] = std::fma(-constant, coefficients[i], coefficients[i - 1]);
            table.rows.push_back({static_cast<double>(i - 1), coefficients[i]});
        }
        result.remainder = clean_residual(coefficients.front(), original_constant);
        coefficients.erase(coefficients.begin());
        if (coefficients.empty()) {
            coefficients = {0};
            table.rows.push_back({0, 0});
        }
        result.steps.push_back({"Q(x) = " + fmt_poly(coefficients), "R = " + fmt(*result.remainder)});
    } else {
        coefficients = multiply_linear(coefficients, constant, slope);
        result.steps.push_back(
            {"Nhân đa thức",
             "cᵢ = (" + fmt(constant) + ") aᵢ + (" + fmt(slope) + ") aᵢ₋₁. Hệ số ngoài dãy bằng 0.", 0});
        result.steps.push_back({"Tích hai đa thức", "A(x) * B(x) = " + fmt_poly(coefficients)});
        table = {"Nhân đa thức", {"Bậc", "Hệ số tích"}, {}};
        for (std::size_t i = 0; i < coefficients.size(); ++i)
            table.rows.push_back({static_cast<double>(i), coefficients[i]});
    }
    result.tables.push_back(std::move(table));
    finish_polynomial(result, std::move(coefficients), 0);
    return result;
}

Result node_polynomial(const Numbers &nodes, std::size_t power, const std::string &variable) {
    require(!variable.empty() && variable.size() <= 4, "Tên biến cần là một chữ cái.");
    require(nodes.size() * power <= 256, "Bậc đa thức nút không được vượt quá 256.");
    Table table{"Hệ số sau từng phép nhân", {"Mốc " + variable}, {}};
    for (std::size_t i = 0; i <= nodes.size(); ++i)
        table.columns.push_back(variable + "^" + std::to_string(i * power));
    Numbers compact{1};
    for (double x : nodes) {
        compact = multiply_linear(compact, -x, 1);
        Numbers row{x};
        row.insert(row.end(), compact.begin(), compact.end());
        table.rows.push_back(std::move(row));
    }
    Result result;
    result.coefficients.resize(nodes.size() * power + 1);
    for (std::size_t i = 0; i < compact.size(); ++i)
        result.coefficients[i * power] = compact[i];
    const std::string argument = power == 1 ? variable : variable + "^" + std::to_string(power);
    std::string points;
    for (const double node : nodes) {
        if (!points.empty())
            points += ", ";
        points += fmt(node);
    }
    std::string rule = "wᵢ₊₁(z) = (z − xᵢ) wᵢ(z). Mỗi hàng ứng với một lần nhân.";
    if (power > 1)
        rule += std::format("\na_({}k + r) = 0 với r = 1,…,{}.", power, power - 1);
    result.steps = {
        {"Nodes", points + "\nĐặt z = " + argument + ". Bắt đầu với w₀(z) = 1."},
        {"Node polynomials' coefficients", rule, 0},
        {"Node Polynomial", "w_" + std::to_string(nodes.size()) + "(" + argument + ") = " +
                                fmt_poly(result.coefficients, variable)}};
    result.tables.push_back(std::move(table));
    return result;
}

} // namespace pps::algorithms
