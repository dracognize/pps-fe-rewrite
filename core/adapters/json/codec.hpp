#pragma once

#include "application/command.hpp"
#include "domain/model.hpp"

#include <nlohmann/json_fwd.hpp>

namespace pps::wire {

	[[nodiscard]] Command		 decode(const nlohmann::json &request);
	[[nodiscard]] nlohmann::json encode(const Result &result);

} // namespace pps::wire
