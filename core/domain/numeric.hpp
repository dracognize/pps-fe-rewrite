#pragma once

#include <algorithm>
#include <cmath>

namespace pps {

inline constexpr double zero_threshold = 1e-12;

[[nodiscard]] inline bool near_zero(double value) {
    return std::abs(value) < zero_threshold;
}

// Only drop residuals small relative to the terms that cancelled. A small
// coefficient or a measurement on its own is not evidence of roundoff.
[[nodiscard]] inline double clean_residual(double value, double scale) {
    return near_zero(value) && std::abs(value) < zero_threshold * std::abs(scale) ? 0.0 : value;
}

[[nodiscard]] inline double clamp_roundoff(double a, double b, double x) {
    const auto [low, high] = std::minmax(a, b);
    const double bound = std::clamp(x, low, high);
    const double tolerance = zero_threshold * std::min(1.0, high - low);
    return std::abs(x - bound) <= tolerance ? bound : x;
}

} // namespace pps
