#include "common.hpp"
#include "domain/validation.hpp"
#include "solvers.hpp"

#include <algorithm>
#include <cmath>
#include <numbers>

namespace pps::algorithms {
namespace {
struct Branch {
    std::size_t first, last; // inclusive
};

bool contains(double a, double b, double query) {
    return std::min(a, b) <= query && query <= std::max(a, b);
}

std::vector<Branch> branches(const Numbers &values, std::optional<double> target) {
    std::vector<Branch> result;
    for (std::size_t first = 0; first + 1 < values.size();) {
        std::size_t last = first + 1;
        if (values[first] != values[last]) {
            const bool rising = values[last] > values[first];
            while (last + 1 < values.size() && values[last + 1] != values[last] &&
                   (values[last + 1] > values[last]) == rising)
                ++last;
            if (!target || contains(values[first], values[last], *target))
                result.push_back({first, last});
        }
        first = last;
    }
    return result;
}

std::size_t window_start(std::size_t size, std::size_t anchor, std::size_t count) {
    const auto before = (count - 1) / 2;
    return std::min(anchor > before ? anchor - before : 0, size - count);
}

Numbers slice(const Numbers &numbers, std::size_t first, std::size_t count) {
    const auto begin = numbers.begin() + static_cast<std::ptrdiff_t>(first);
    return {begin, begin + static_cast<std::ptrdiff_t>(count)};
}

Interpolation reverse_strategy(InverseMethod method) {
    using enum InverseMethod;
    switch (method) {
    case lagrange:
        return Interpolation::lagrange;
    case newton_forward:
        return Interpolation::newton_forward;
    case newton_backward:
        return Interpolation::newton_backward;
    case inverse_iteration:
        break;
    }
    throw std::logic_error("Không thể nội suy trực tiếp bằng phương pháp lặp.");
}

double reverse_branch(const Samples &data, Branch branch, double target, std::size_t count,
                      InverseMethod method, Result &result) {
    const auto length = branch.last - branch.first + 1;
    count = std::min(length, count);
    Samples swapped{slice(data.values, branch.first, length), slice(data.nodes, branch.first, length)};
    const bool descending = swapped.nodes.front() > swapped.nodes.back();
    if (descending) {
        std::ranges::reverse(swapped.nodes);
        std::ranges::reverse(swapped.values);
    }
    const auto right =
        std::lower_bound(swapped.nodes.begin(), swapped.nodes.end(), target) - swapped.nodes.begin();
    const auto first = window_start(swapped.size(), static_cast<std::size_t>(right) - 1, count);
    Samples selected{slice(swapped.nodes, first, count), slice(swapped.values, first, count)};
    auto polynomial = interpolate(reverse_strategy(method), selected, target);
    const auto x = *polynomial.value;
    const auto start = descending ? branch.last - first + 1 - count : branch.first + first;
    Table pairs{"Mốc nội suy ngược", {"i", "yᵢ", "xᵢ"}, {}};
    for (std::size_t i = 0; i < count; ++i)
        pairs.rows.push_back({static_cast<double>(descending ? start + count - 1 - i : start + i),
                              selected.nodes[i], selected.values[i]});
    result.steps.push_back(
        {"Interval [" + std::to_string(branch.first) + ".." + std::to_string(branch.last) + "]",
         "Selection [" + std::to_string(start) + ".." + std::to_string(start + count - 1) +
             "]. Đổi vai trò x và y, sắp " + std::to_string(count) +
             " mốc theo y tăng dần. Trong các bước nội suy tiếp theo, xᵢ là tung độ ban đầu và yᵢ là "
             "hoành độ ban đầu.",
         result.tables.size()});
    result.tables.push_back(std::move(pairs));
    // Keep each branch's derivation together and rebase its local table references.
    for (auto &step : polynomial.steps) {
        if (step.table)
            *step.table += result.tables.size();
        result.steps.push_back(std::move(step));
    }
    for (auto &table : polynomial.tables)
        result.tables.push_back(std::move(table));
    result.steps.push_back(
        {method == InverseMethod::lagrange         ? "Lagrange"
         : method == InverseMethod::newton_forward ? "Newton tiến"
                                                   : "Newton lùi",
         "P(y) = " + fmt_poly(polynomial.coefficients, "y") + "\nx = P(" + fmt(target) + ") = " + fmt(x)});
    require(contains(swapped.values[right - 1], swapped.values[right], x),
            "Nghiệm nằm ngoài khoảng cách ly. Hãy giảm số mốc.");
    return x;
}

// Newton interpolation on t=0,1,... or t=0,-1,... . The secant through
// the two bracketing points is the linear part of the fixed-point map.
double iterate(const Samples &data, std::size_t left, double target, std::size_t count, double tolerance,
               Result &result) {
    Table history{"Các bước lặp", {"x trái", "k", "t trước", "t mới", "Sai số", "x"}, {}};
    const bool forward = data.size() - left >= left + 2;
    const auto origin = forward ? left : left + 1;
    count = std::min(count, forward ? data.size() - origin : origin + 1);
    const double step = data.nodes[left + 1] - data.nodes[left];
    const double delta_y = data.values[left + 1] - data.values[left];
    Samples local;
    for (std::size_t k = 0; k < count; ++k) {
        local.nodes.push_back(static_cast<double>(k));
        local.values.push_back(data.values[forward ? origin + k : origin - k]);
    }
    auto expansion = interpolate(Interpolation::newton_equal_forward, local, 0);
    const auto &coefficients = expansion.coefficients;
    const double direction = forward ? 1 : -1;
    double t = (target - data.values[origin]) / delta_y;
    auto normalized = coefficients;
    if (!forward)
        for (std::size_t i = 1; i < normalized.size(); i += 2)
            normalized[i] = -normalized[i];
    result.steps.push_back(
        {"Isolating interval [" + fmt(data.nodes[left]) + ", " + fmt(data.nodes[left + 1]) + "]",
         "p = " + std::to_string(left) + ", h = " + fmt(step) + ", Δyₚ = " + fmt(delta_y)});
    auto &differences = expansion.tables.front();
    differences.columns.front() = "k";
    result.steps.push_back({"Finite differences table",
                            std::string("Lấy y tại các mốc x = ") + fmt(data.nodes[origin]) +
                                (forward ? " + " : " − ") + "k × " + fmt(step) +
                                ". Mỗi cột sai phân lấy hàng sau trừ hàng trước. Dùng hàng đầu để lập "
                                "đa thức Newton theo " +
                                (forward ? "t." : "−t."),
                            result.tables.size()});
    result.tables.push_back(std::move(differences));
    result.steps.push_back({"Selected polynomial", std::string(forward ? "Newton tiến" : "Newton lùi") +
                                                       ", dùng " + std::to_string(count) +
                                                       " mốc từ x = " + fmt(data.nodes[origin]) +
                                                       ".\nP(t) = " + fmt_poly(normalized, "t") +
                                                       "\nP(0) = " + fmt(normalized.front())});
    result.steps.push_back({"Fixed point iterations",
                            "ϕ(t) = t + (ȳ − P(t)) / Δyₚ\nt₀ = (" + fmt(target) + " − (" +
                                fmt(data.values[origin]) + ")) / (" + fmt(delta_y) + ") = " + fmt(t) +
                                "\ntₖ₊₁ = ϕ(tₖ). Dừng khi h |tₖ₊₁ − tₖ| ≤ " + fmt(tolerance) + ".",
                            result.tables.size()});
    constexpr int max_iterations = 256;
    for (int iteration = 1; iteration <= max_iterations; ++iteration) {
        const double next = t + (target - horner(coefficients, direction * t)) / delta_y;
        require(std::isfinite(next), "Phép lặp phân kỳ. Hãy giảm số mốc.");
        const double error = std::abs(next - t) * step;
        const double x = std::fma(next, step, data.nodes[origin]);
        history.rows.push_back({data.nodes[left], static_cast<double>(iteration), t, next, error, x});
        if (error <= tolerance) {
            require(contains(data.nodes[left], data.nodes[left + 1], x),
                    "Phép lặp ra ngoài khoảng cách ly. Hãy giảm số mốc.");
            history.highlight_label = "Sai số và nghiệm tại lần lặp đạt yêu cầu.";
            history.highlights.emplace_back(history.rows.size() - 1, 4);
            history.highlights.emplace_back(history.rows.size() - 1, 5);
            result.tables.push_back(std::move(history));
            result.steps.push_back({"Root", "x = " + fmt(data.nodes[origin]) + " + (" + fmt(next) + ") × " +
                                                fmt(step) + " = " + fmt(x)});
            return x;
        }
        t = next;
    }
    throw std::domain_error("Phép lặp chưa hội tụ sau 256 bước. Hãy giảm số mốc.");
}

} // namespace

Result select_points(const Samples &data, double query, std::size_t count, bool uniform) {
    require(contains(data.nodes.front(), data.nodes.back(), query), "Giá trị x nằm ngoài khoảng dữ liệu.");
    const auto upper = uniform ? std::upper_bound(data.nodes.begin(), data.nodes.end(), query)
                               : std::lower_bound(data.nodes.begin() + 1, data.nodes.end(), query);
    const auto anchor = static_cast<std::size_t>(upper - data.nodes.begin()) - 1;
    const auto first = window_start(data.nodes.size(), anchor, count);
    Result result;
    result.nodes = slice(data.nodes, first, count);
    result.values = slice(data.values, first, count);
    result.steps.push_back({"Xác định vị trí của x = " + fmt(query),
                            (uniform ? "p = ⌊(x − x₀) / h⌋, h = " + fmt(data.nodes[1] - data.nodes[0])
                                     : std::string("Chọn p nhỏ nhất sao cho xₚ ≤ x ≤ xₚ₊₁")) +
                                ", p = " + std::to_string(anchor) + "."});
    result.steps.push_back(
        {"Selected interval [" + fmt(result.nodes.front()) + ", " + fmt(result.nodes.back()) + "]",
         "Lấy " + std::to_string(count) + " mốc từ p − ⌊(m − 1) / 2⌋ với m = " + std::to_string(count) +
             ". Dịch cả đoạn nếu vượt biên. Chỉ số đầu là " + std::to_string(first) + ", cuối là " +
             std::to_string(first + count - 1) + ".",
         0});
    Table table{"Các mốc đã chọn", {"i", "xᵢ", "yᵢ"}, {}};
    table.highlight_label = "Mốc dùng để chọn dãy điểm.";
    table.highlights.emplace_back(anchor - first, 1);
    for (std::size_t i = first; i < first + count; ++i)
        table.rows.push_back({static_cast<double>(i), data.nodes[i], data.values[i]});
    result.tables.push_back(std::move(table));
    return result;
}

Result ranges(const Samples &data, std::optional<double> target) {
    Result result;
    result.intervals.emplace();
    Table changes{"Chiều biến thiên", {"i", "yᵢ", "yᵢ₊₁", "Δyᵢ"}, {}};
    for (std::size_t i = 0; i + 1 < data.size(); ++i)
        changes.rows.push_back({static_cast<double>(i), data.values[i], data.values[i + 1],
                                data.values[i + 1] - data.values[i]});
    result.steps.push_back(
        {"Xét dấu sai phân",
         "Δyᵢ = yᵢ₊₁ − yᵢ. Ghép các đoạn có sai phân cùng dấu, dừng khi gặp 0 hoặc đổi dấu.", 0});
    result.tables.push_back(std::move(changes));
    result.steps.push_back(
        {target ? "Isolating intervals for y = " + fmt(*target) : "Monotonic intervals",
         target ? "Giữ các khoảng đơn điệu [p, q] thỏa (yₚ − ȳ)(y_q − ȳ) ≤ 0."
                : "Ghi lại chỉ số đầu p và cuối q của mỗi khoảng tăng hoặc giảm nghiêm ngặt.",
         1});
    Table table{target ? "Khoảng cách ly" : "Khoảng đơn điệu",
                {"pᵢ", "qᵢ", "x đầu", "x cuối", "y đầu", "y cuối"},
                {}};
    for (const auto &[start, end] : branches(data.values, target)) {
        result.intervals->push_back({data.nodes[start], data.nodes[end]});
        table.rows.push_back({static_cast<double>(start), static_cast<double>(end), data.nodes[start],
                              data.nodes[end], data.values[start], data.values[end]});
    }
    result.tables.push_back(std::move(table));
    return result;
}

Result inverse(const Samples &data, double target, std::size_t count, InverseMethod method,
               double tolerance) {
    Result result = ranges(data, target);
    auto &roots = result.roots.emplace();
    for (std::size_t i = 0; i < data.size(); ++i) {
        if (data.values[i] == target) {
            roots.push_back(data.nodes[i]);
            result.steps.push_back({"Nghiệm tại mốc", "y[" + std::to_string(i) + "] = " + fmt(target) +
                                                          " nên x = " + fmt(data.nodes[i]) + "."});
        }
        if (method == InverseMethod::inverse_iteration && i + 1 < data.size() && data.values[i] != target &&
            data.values[i + 1] != target && contains(data.values[i], data.values[i + 1], target))
            roots.push_back(iterate(data, i, target, count, tolerance, result));
    }
    if (method != InverseMethod::inverse_iteration) {
        for (const auto branch : branches(data.values, target)) {
            const auto begin = data.values.begin() + static_cast<std::ptrdiff_t>(branch.first);
            const auto end = data.values.begin() + static_cast<std::ptrdiff_t>(branch.last + 1);
            if (std::find(begin, end, target) != end)
                continue;
            const auto x = reverse_branch(data, branch, target, count, method, result);
            require(std::isfinite(x), "Không thể nội suy ngược. Hãy giảm số mốc.");
            roots.push_back(x);
        }
    }
    std::ranges::sort(roots);
    Table solutions{"Nghiệm x", {"x", "y mục tiêu"}, {}};
    for (double x : roots)
        solutions.rows.push_back({x, target});
    result.steps.push_back(
        {"Roots for y = " + fmt(target),
         roots.empty() ? "Không tìm thấy nghiệm trong miền dữ liệu."
                       : "Sắp xếp " + std::to_string(roots.size()) + " nghiệm theo thứ tự tăng dần.",
         result.tables.size()});
    result.tables.push_back(std::move(solutions));
    return result;
}

Result chebyshev(double lower, double upper, std::size_t count) {
    require(lower < upper, "Cận dưới phải nhỏ hơn cận trên.");
    Table table{"Mốc Chebyshev", {"i", "xᵢ"}, {}};
    Result result;
    result.steps = {{"Mốc Chebyshev", "θᵢ = (2i + 1)π / (2n), n = " + std::to_string(count)},
                    {"Đổi biến về [" + fmt(lower) + ", " + fmt(upper) + "]",
                     "xᵢ = (a + b)/2 − (b − a) cos(θᵢ)/2, i = 0, …, n − 1.", 0}};
    for (std::size_t i = 0; i < count; ++i) {
        const double angle = std::numbers::pi * (static_cast<double>(i) + 0.5) / static_cast<double>(count);
        const double x = std::lerp(lower, upper, 0.5 - 0.5 * std::cos(angle));
        require(x > (i ? result.nodes.back() : lower) && x < upper,
                "Khoảng quá nhỏ để biểu diễn các mốc phân biệt.");
        result.nodes.push_back(x);
        table.rows.push_back({static_cast<double>(i), x});
    }
    result.tables.push_back(std::move(table));
    return result;
}

} // namespace pps::algorithms
