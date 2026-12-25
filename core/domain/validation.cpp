#include "validation.hpp"

#include <cmath>

namespace pps {
namespace {

void check_number(double value) {
    if (!std::isfinite(value))
        throw std::domain_error(
            "Kết quả vượt giới hạn số hoặc hàm không xác định. Hãy kiểm tra lại dữ liệu.");
}

void check_values(const Numbers &values) {
    for (double value : values)
        check_number(value);
}

void check_pairs(const Pairs &pairs) {
    for (const auto &[x, y] : pairs) {
        check_number(x);
        check_number(y);
    }
}

} // namespace

void check_size(std::size_t size, std::size_t minimum, std::size_t maximum) {
    if (size < minimum || size > maximum)
        throw std::invalid_argument("Cần từ " + std::to_string(minimum) + " đến " +
                                    std::to_string(maximum) + " số.");
}

void check_basis_size(std::size_t size) {
    require(size > 0 && size <= 32, "Cần từ 1 đến 32 hàm cơ sở.");
}

void check_expression(std::string_view expression) {
    require(!expression.empty() && expression.size() <= 256,
            "Mỗi hàm cơ sở cần là chuỗi tối đa 256 ký tự.");
}

void validate_result(const Result &result) {
    for (auto value : {result.value, result.remainder, result.sse, result.mse, result.rmse})
        if (value)
            check_number(*value);
    check_values(result.coefficients);
    check_values(result.nodes);
    check_values(result.values);
    if (result.roots)
        check_values(*result.roots);
    if (result.intervals)
        check_pairs(*result.intervals);
    check_pairs(result.curve);
    for (const auto &piece : result.spline_expansion)
        check_values(piece);

    for (const auto &step : result.steps)
        if (step.table && *step.table >= result.tables.size())
            throw std::logic_error("Thiếu bảng trong lời giải.");

    for (const auto &table : result.tables) {
        for (const auto &row : table.rows) {
            // Difference tables are triangular. The adapter pads only on export.
            if (row.size() > table.columns.size())
                throw std::logic_error("Số ô vượt quá số cột của bảng.");
            check_values(row);
        }
        for (const auto &[row, column] : table.highlights)
            if (row >= table.rows.size() || column >= table.rows[row].size())
                throw std::logic_error("Ô đánh dấu nằm ngoài dữ liệu của bảng.");
    }
}

} // namespace pps
