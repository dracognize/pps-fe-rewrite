#include "common.hpp"
#include "domain/numeric.hpp"

#include <cmath>

namespace pps::algorithms {

std::string fmt_poly(const Numbers &coefficients, std::string variable) {
    std::string text;
    for (auto i = coefficients.size(); i-- > 0;) {
        const auto value = coefficients[i];
        if (value == 0)
            continue;
        if (!text.empty())
            text += value < 0 ? " − " : " + ";
        else if (value < 0)
            text += "−";
        if (!i || !near_zero(std::abs(value) - 1))
            text += fmt(std::abs(value));
        if (i)
            text += variable;
        if (i > 1)
            text += "^" + std::to_string(i);
    }
    return text.empty() ? "0" : text;
}

Pairs sample(double lower, double upper, const Function &evaluate) {
    constexpr std::size_t segments = 200;
    Pairs points;
    points.reserve(segments + 1);
    for (std::size_t i = 0; i <= segments; ++i) {
        const double x = std::lerp(lower, upper, static_cast<double>(i) / segments);
        points.push_back({x, evaluate(x)});
    }
    return points;
}

} // namespace pps::algorithms
