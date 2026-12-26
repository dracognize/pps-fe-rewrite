#pragma once

#include "domain/methods.hpp"
#include "domain/model.hpp"

#include <variant>

namespace pps {

	struct Interpolate {
			Interpolation		  method{};
			Samples				  data;
			std::optional<double> query{};
	};

	struct SelectPoints {
			Samples		data;
			double		query{};
			std::size_t count{};
			bool		uniform{};
	};

	struct Ranges {
			Samples				  data;
			std::optional<double> target{};
	};

	struct Inverse {
			Samples		  data;
			double		  target{};
			std::size_t	  count{};
			InverseMethod method{};
			double		  tolerance = 0;
	};

	struct Chebyshev {
			double		lower{};
			double		upper{};
			std::size_t count{};
	};

	struct Fit {
			Samples				  data;
			std::optional<double> query;
			Labels				  basis;
			bool				  descending_powers = false;
	};

	struct Spline {
			SplineDegree		  degree{};
			Samples				  data;
			std::optional<double> query{};
			Matrix				  boundary{};
	};

	struct Evaluate {
			Numbers coefficients;
			double	query{};
			// A derivative of order zero includes a division trace. Plain evaluation does not.
			std::optional<std::size_t> order{};
	};

	struct Factor {
			FactorOperation operation{};
			Numbers			coefficients;
			Numbers			factor;
	};

	struct NodePolynomial {
			Numbers		nodes;
			std::size_t power{};
			std::string variable = "x";
	};

	using Command = std::variant<Interpolate,
								 SelectPoints,
								 Ranges,
								 Inverse,
								 Chebyshev,
								 Fit,
								 Spline,
								 Evaluate,
								 Factor,
								 NodePolynomial>;

} // namespace pps
