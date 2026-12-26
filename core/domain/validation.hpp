#pragma once

#include "domain/model.hpp"

#include <stdexcept>
#include <string_view>

namespace pps {

	inline constexpr std::size_t max_points			 = 128;
	inline constexpr std::size_t max_coefficients	 = 256;
	inline constexpr std::size_t max_chebyshev_nodes = 256;
	inline constexpr std::size_t max_node_power		 = 16;

	inline void require(bool valid, std::string_view message) {
		if (!valid)
			throw std::invalid_argument(std::string(message));
	}

	// Both the decoder (before allocating) and direct C++ calls use these bounds.
	void check_size(std::size_t size, std::size_t minimum, std::size_t maximum);
	void check_basis_size(std::size_t size);
	void check_expression(std::string_view expression);

	// Check the solution before it crosses any output boundary.
	void validate_result(const Result &result);

} // namespace pps
