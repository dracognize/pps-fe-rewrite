#pragma once

#include <string>
#include <string_view>

namespace pps {
	[[nodiscard]] std::string dispatch(std::string_view input);
}
