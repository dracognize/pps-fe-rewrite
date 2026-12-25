#include "common.hpp"
#include "domain/validation.hpp"
#include "solvers.hpp"

#include "linear_system.hpp"

#include <algorithm>
#include <cmath>

namespace pps::algorithms {
using Eigen::MatrixXd;
using Eigen::VectorXd;

Result fit(const Samples &data, double query, const Labels &basis) {
    require(basis.size() <= data.size(), "Số hàm cơ sở không được vượt quá số điểm.");
    std::vector<Function> functions;
    for (const auto &label : basis)
        functions.push_back(compile_expression(label));
    MatrixXd design(data.size(), functions.size());
    VectorXd observations(data.size());

    for (std::size_t i = 0; i < data.size(); ++i) {
        for (std::size_t j = 0; j < functions.size(); ++j) {
            const double value = functions[j](data.nodes[i]);
            require(std::isfinite(value),
                    "Hàm cơ sở không xác định tại mốc thứ " + std::to_string(i + 1) + ".");
            design(i, j) = value;
        }
        observations[i] = data.values[i];
    }
    const auto weights =
        solve_system(design, observations, "Các hàm cơ sở phụ thuộc tuyến tính trên dữ liệu đã nhập.");
    const auto predict = [&](double x) {
        double value{};
        for (std::size_t j = 0; j < functions.size(); ++j)
            value = std::fma(weights[j], functions[j](x), value);
        return value;
    };
    Table residuals{"Sai số tại từng điểm", {"xᵢ", "yᵢ", "ŷᵢ", "yᵢ − ŷᵢ", "(yᵢ − ŷᵢ)²"}, {}};
    double sum{};
    for (std::size_t i = 0; i < data.size(); ++i) {
        const double prediction = predict(data.nodes[i]);
        const double error = data.values[i] - prediction;
        sum = std::fma(error, error, sum);
        residuals.rows.push_back({data.nodes[i], data.values[i], prediction, error, error * error});
    }
    Result result;
    result.coefficients.assign(weights.data(), weights.data() + weights.size());
    result.value = predict(query);
    result.sse = sum;
    result.mse = sum / static_cast<double>(data.size());
    result.rmse = std::sqrt(*result.mse);
    // A basis may be defined at every measurement but singular between them.
    try {
        auto curve = sample(data.nodes.front(), data.nodes.back(), predict);
        if (std::ranges::all_of(curve, [](const Pair &point) { return std::isfinite(point[1]); }))
            result.curve = std::move(curve);
    } catch (const std::domain_error &) {
        result.curve.clear();
    }
    result.tables.push_back(std::move(residuals));
    // Preserve PPS display order without changing the public coefficient order.
    Labels labels = basis;
    MatrixXd shown = design;
    VectorXd solution = weights;
    if (basis == Labels{"1", "x"} || basis == Labels{"1", "x", "x^2"}) {
        std::ranges::reverse(labels);
        shown = design.rowwise().reverse();
        solution.reverseInPlace();
    }
    auto phi = augmented(shown, observations, "Ma trận thiết kế", labels);
    phi.columns.back() = "yᵢ";
    result.tables.push_back(std::move(phi));
    auto normal = augmented(shown.transpose() * shown, shown.transpose() * observations, "M | Φᵀy", labels);
    normal.columns.back() = "Φᵀy";
    result.tables.push_back(std::move(normal));
    Table coefficients{
        "Coefficient matrix", labels, {Numbers(solution.data(), solution.data() + solution.size())}};
    result.tables.push_back(std::move(coefficients));
    std::string function;
    for (std::size_t j = 0; j < labels.size(); ++j) {
        if (j)
            function += solution[j] < 0 ? " − " : " + ";
        function += fmt(j ? std::abs(solution[j]) : solution[j]);
        if (labels[j] != "1")
            function += " · (" + labels[j] + ")";
    }
    result.steps = {
        {"Design matrix Φ", "Φᵢⱼ = φⱼ(xᵢ). Mỗi hàng ứng với một điểm dữ liệu.", 1},
        {"Matrix M = Φᵀ * Φ", "Mᵢⱼ = Σₖ φᵢ(xₖ) φⱼ(xₖ). Cột cuối là Matrix Φᵀ * y với bᵢ = Σₖ φᵢ(xₖ)yₖ.", 2},
        {"Coefficient matrix", "Mα = Φᵀy. Dùng phân rã QR trên Φ để giải bài toán bình phương tối thiểu.",
         3},
        {"Approximation function F(x)", "F(x) = " + function},
        {"Calculate error", "eᵢ = yᵢ − F(xᵢ)", 0},
        {"Error", "SSE = Σ eᵢ² = " + fmt(sum) + ", MSE = SSE/n = " + fmt(*result.mse) +
                      ", RMSE = √MSE = " + fmt(*result.rmse)},
        {"Thay giá trị", "F(" + fmt(query) + ") = " + fmt(*result.value)}};
    return result;
}

} // namespace pps::algorithms
