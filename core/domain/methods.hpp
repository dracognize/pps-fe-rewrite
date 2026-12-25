#pragma once

#include <stdexcept>

namespace pps {

enum class Interpolation {
    newton_forward,
    newton_backward,
    newton_equal_forward,
    newton_equal_backward,
    lagrange,
    gauss1,
    gauss2,
    bessel,
    stirling
};

[[nodiscard]] constexpr bool uses_uniform_grid(Interpolation method) {
    using enum Interpolation;
    switch (method) {
    case lagrange:
    case newton_forward:
    case newton_backward:
        return false;
    case newton_equal_forward:
    case newton_equal_backward:
    case gauss1:
    case gauss2:
    case bessel:
    case stirling:
        return true;
    }
    throw std::invalid_argument("Phương pháp nội suy không hợp lệ.");
}

enum class InverseMethod { lagrange, newton_forward, newton_backward, inverse_iteration };
enum class SplineDegree { linear, quadratic, cubic };
enum class FactorOperation { multiply, divide };

} // namespace pps
