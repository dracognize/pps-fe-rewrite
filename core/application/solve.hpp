#pragma once

#include "application/command.hpp"

namespace pps {

	// Own the command so in-place algorithms may reuse its storage.
	// Invalid data or a numerical failure throws a standard exception.
	[[nodiscard]] Result execute(Command command);

} // namespace pps
