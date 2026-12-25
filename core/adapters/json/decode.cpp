#include "codec.hpp"
#include "domain/validation.hpp"

#include <nlohmann/json.hpp>

#include <cmath>
#include <cstddef>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

namespace pps::wire {
namespace {
using Json = nlohmann::json;

double number(const Json &item) {
    require(item.is_number() && std::isfinite(item.get<double>()), "Cần nhập số hữu hạn.");
    return item.get<double>();
}

Numbers numbers(const Json &items, std::size_t minimum, std::size_t maximum) {
    check_size(items.is_array() ? items.size() : 0, minimum, maximum);
    Numbers values;
    values.reserve(items.size());
    for (const auto &value : items)
        values.push_back(number(value));
    return values;
}

class Input {
  public:
    explicit Input(const Json &request) : request_(request) {}

    const Json &field(const std::string &key) const {
        if (!request_.contains(key))
            throw std::invalid_argument("Thiếu trường " + key + ".");
        return request_.at(key);
    }
    double real(const std::string &key) const { return number(field(key)); }

    std::size_t integer(const std::string &key, std::size_t minimum, std::size_t maximum) const {
        const double value = real(key);
        require(value >= static_cast<double>(minimum) && value <= static_cast<double>(maximum) &&
                    std::trunc(value) == value,
                key + " phải là số nguyên từ " + std::to_string(minimum) + " đến " +
                    std::to_string(maximum) + ".");
        return static_cast<std::size_t>(value);
    }

    Labels basis() const {
        const auto &items = field("basis");
        check_basis_size(items.is_array() ? items.size() : 0);
        Labels labels;
        labels.reserve(items.size());
        for (const auto &entry : items) {
            const auto expression = entry.is_string()
                                        ? std::string_view(entry.get_ref<const std::string &>())
                                        : std::string_view{};
            check_expression(expression);
            labels.emplace_back(expression);
        }
        return labels;
    }

    Samples samples() const {
        auto nodes = numbers(field("nodes"), 2, max_points);
        auto values = numbers(field("values"), nodes.size(), nodes.size());
        return {std::move(nodes), std::move(values)};
    }

    Numbers coefficients() const { return numbers(field("a"), 1, max_coefficients); }

    std::optional<double> query() const {
        if (!request_.contains("x"))
            return std::nullopt;
        return real("x");
    }

    Matrix cubic_boundary() const {
        const auto &matrix = field("boundary");
        require(matrix.is_array() && matrix.size() == 2, "Điều kiện biên cần 2 hàng, mỗi hàng 5 số.");
        return {numbers(matrix[0], 5, 5), numbers(matrix[1], 5, 5)};
    }

    std::string variable() const { return request_.value("variable", std::string("x")); }

  private:
    const Json &request_;
};

template <Interpolation method> Command interpolation(const Input &input) {
    return Interpolate{method, input.samples(), input.query()};
}

template <bool uniform> Command selection(const Input &input) {
    auto data = input.samples();
    const auto count = input.integer("count", 2, data.size());
    return SelectPoints{std::move(data), input.real("x"), count, uniform};
}

InverseMethod inverse_method(const Json &name) {
    if (name == "lagrange")
        return InverseMethod::lagrange;
    if (name == "forward")
        return InverseMethod::newton_forward;
    if (name == "backward")
        return InverseMethod::newton_backward;
    throw std::invalid_argument("Chọn Lagrange hoặc Newton tiến/lùi.");
}

Command inverse(const Input &input, InverseMethod method, double tolerance = 0) {
    auto data = input.samples();
    const auto count = input.integer("count", 2, data.size());
    return Inverse{std::move(data), input.real("target"), count, method, tolerance};
}

template <FactorOperation operation> Command factor(const Input &input) {
    return Factor{operation, input.coefficients(), numbers(input.field("b"), 2, 2)};
}

struct Operation {
    std::string_view name;
    Command (*create)(const Input &);
};

constexpr Operation operations[] = {
    {"newton_forward", interpolation<Interpolation::newton_forward>},
    {"newton_backward", interpolation<Interpolation::newton_backward>},
    {"newton_equal_forward", interpolation<Interpolation::newton_equal_forward>},
    {"newton_equal_backward", interpolation<Interpolation::newton_equal_backward>},
    {"lagrange", interpolation<Interpolation::lagrange>},
    {"gauss1", interpolation<Interpolation::gauss1>},
    {"gauss2", interpolation<Interpolation::gauss2>},
    {"stirling", interpolation<Interpolation::stirling>},
    {"bessel", interpolation<Interpolation::bessel>},
    {"inverse",
     [](const Input &input) -> Command { return inverse(input, inverse_method(input.field("method"))); }},
    {"inverse_iteration",
     [](const Input &input) -> Command {
         return inverse(input, InverseMethod::inverse_iteration, input.real("tolerance"));
     }},
    {"select", selection<false>},
    {"select_equal", selection<true>},
    {"monotonic", [](const Input &input) -> Command { return Ranges{input.samples(), std::nullopt}; }},
    {"isolating",
     [](const Input &input) -> Command { return Ranges{input.samples(), input.real("target")}; }},
    {"chebyshev",
     [](const Input &input) -> Command {
         return Chebyshev{input.real("lower"), input.real("upper"),
                          input.integer("count", 1, max_chebyshev_nodes)};
     }},
    {"fit_linear",
     [](const Input &input) -> Command { return Fit{input.samples(), input.query(), {"1", "x"}, true}; }},
    {"fit_quadratic",
     [](const Input &input) -> Command {
         return Fit{input.samples(), input.query(), {"1", "x", "x^2"}, true};
     }},
    {"fit",
     [](const Input &input) -> Command { return Fit{input.samples(), input.query(), input.basis()}; }},
    {"spline_linear",
     [](const Input &input) -> Command {
         return Spline{SplineDegree::linear, input.samples(), input.query(), {}};
     }},
    {"spline_quadratic",
     [](const Input &input) -> Command {
         return Spline{SplineDegree::quadratic,
                       input.samples(),
                       input.query(),
                       {{input.real("alpha"), input.real("beta"), input.real("gamma")}}};
     }},
    {"spline_cubic",
     [](const Input &input) -> Command {
         return Spline{SplineDegree::cubic, input.samples(), input.query(), input.cubic_boundary()};
     }},
    {"evaluate",
     [](const Input &input) -> Command {
         return Evaluate{input.coefficients(), input.real("x"), std::nullopt};
     }},
    {"derivative",
     [](const Input &input) -> Command {
         return Evaluate{input.coefficients(), input.real("x"),
                         input.integer("order", 0, max_coefficients)};
     }},
    {"multiply", factor<FactorOperation::multiply>},
    {"divide", factor<FactorOperation::divide>},
    {"node_polynomial",
     [](const Input &input) -> Command {
         return NodePolynomial{numbers(input.field("nodes"), 1, max_points),
                               input.integer("power", 1, max_node_power), input.variable()};
     }},
};
static_assert(
    [] {
        for (const auto &entry : operations) {
            if (entry.name.empty() || !entry.create)
                return false;
            for (const auto &other : operations)
                if (&entry != &other && entry.name == other.name)
                    return false;
        }
        return true;
    }(),
    "Each operation must have a unique name and a factory");
} // namespace

Command decode(const Json &request) {
    const Input input(request);
    const auto &name = input.field("op").get_ref<const std::string &>();
    for (const auto &operation : operations)
        if (operation.name == name)
            return operation.create(input);
    throw std::invalid_argument("Phương pháp không được hỗ trợ.");
}

} // namespace pps::wire
