#include "application/solve.hpp"

#include <iostream>
#include <limits>
#include <stdexcept>
#include <utility>

namespace {
void rejects(pps::Command command, const char *message) {
    try {
        (void)pps::execute(std::move(command));
    } catch (const std::invalid_argument &) {
        return;
    }
    throw std::runtime_error(message);
}
} // namespace

int main() try {
    using namespace pps;
    const Samples data{{2, 4, 8}, {4, 16, 64}};
    const auto midpoint = execute(Interpolate{Interpolation::newton_forward, data});
    if (midpoint.value != 25.0)
        throw std::runtime_error("Missing query must use the midpoint of [2, 8]");

    const auto plain = execute(Evaluate{{1, 2, 3}, 2});
    const auto order_zero = execute(Evaluate{{1, 2, 3}, 2, 0});
    if (plain.value != 17.0 || order_zero.value != plain.value ||
        order_zero.tables.size() != plain.tables.size() + 1)
        throw std::runtime_error("Order zero must preserve the value and add the division trace");

    rejects(Factor{static_cast<FactorOperation>(99), {1, 2}, {1, 1}}, "Unknown factor operation");
    rejects(Inverse{data, 4, 2, static_cast<InverseMethod>(99)}, "Unknown inverse method at exact node");
    rejects(Interpolate{static_cast<Interpolation>(99), data}, "Unknown interpolation");
    rejects(Fit{data, 3, {""}}, "Accepted an empty expression");
    rejects(Interpolate{Interpolation::lagrange, {{0, 1}, {}}}, "Accepted missing values");
    rejects(Spline{SplineDegree::cubic, data, 3, {{1, 0}, {0, 1}}}, "Accepted invalid boundary");
    rejects(SelectPoints{data, 3, 4, false}, "Selected more nodes than supplied");
    rejects(Evaluate{{1, 2}, std::numeric_limits<double>::quiet_NaN()}, "Accepted NaN query");
} catch (const std::exception &error) {
    std::cerr << error.what() << '\n';
    return 1;
}
