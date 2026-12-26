#pragma once

#include <nlohmann/json.hpp>

namespace pps {

	// No I/O or shared state. Invalid inputs and numerical failures throw std::exception.
	[[nodiscard]] nlohmann::json solve(const nlohmann::json &request);

} // namespace pps
