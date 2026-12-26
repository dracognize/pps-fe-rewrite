#pragma once

#include "domain/methods.hpp"
#include "domain/model.hpp"

namespace pps::algorithms {

	// Internal kernels receive checked data from the application layer.
	[[nodiscard]] Result interpolate(Interpolation method, const Samples &data, double query);
	[[nodiscard]] Result
	select_points(const Samples &data, double query, std::size_t count, bool uniform);
	[[nodiscard]] Result ranges(const Samples &data, std::optional<double> target);
	[[nodiscard]] Result inverse(const Samples &data,
								 double			target,
								 std::size_t	count,
								 InverseMethod	method,
								 double			tolerance);
	[[nodiscard]] Result chebyshev(double lower, double upper, std::size_t count);
	[[nodiscard]] Result
	fit(const Samples &data, double query, const Labels &basis, bool descending_powers);
	[[nodiscard]] Result
	spline(SplineDegree degree, const Samples &data, double query, const Matrix &boundary);
	[[nodiscard]] Result
	evaluate(Numbers coefficients, double query, std::optional<std::size_t> order);
	[[nodiscard]] Result
	factor(FactorOperation operation, Numbers coefficients, const Numbers &factor);
	[[nodiscard]] Result
	node_polynomial(const Numbers &nodes, std::size_t power, const std::string &variable);

} // namespace pps::algorithms
