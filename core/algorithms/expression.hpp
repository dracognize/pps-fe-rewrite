#pragma once

#include <functional>
#include <string_view>

namespace pps {

	using Function = std::function<double(double)>;

	[[nodiscard]] Function compile_expression(std::string_view source);

} // namespace pps
