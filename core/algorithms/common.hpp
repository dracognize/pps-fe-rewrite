#pragma once

#include "domain/model.hpp"
#include "domain/validation.hpp"
#include "expression.hpp"

#include <format>

namespace pps::algorithms {

[[nodiscard]] inline std::string fmt(double value) {
    return std::format("{:.12g}", value == 0 ? 0 : value);
}

[[nodiscard]] std::string fmt_poly(const Numbers &coefficients, std::string variable = "x");

[[nodiscard]] Pairs sample(double lower, double upper, const Function &evaluate);
[[nodiscard]] double horner(const Numbers &coefficients, double x);
[[nodiscard]] Numbers multiply_linear(const Numbers &coefficients, double constant, double slope);

} // namespace pps::algorithms
