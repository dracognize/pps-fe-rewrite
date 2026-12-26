#pragma once

#include <array>
#include <cstddef>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace pps {

	using Numbers = std::vector<double>;
	using Matrix  = std::vector<Numbers>;
	using Pair	  = std::array<double, 2>;
	using Pairs	  = std::vector<Pair>;
	using Labels  = std::vector<std::string>;

	struct Samples {
			Numbers					  nodes;
			Numbers					  values;
			[[nodiscard]] std::size_t size() const noexcept {
				return nodes.size();
			}
	};

	struct Table {
			std::string title;
			Labels		columns;
			Matrix		rows;
			// Zero-based data cells (row, column), excluding the header.
			std::vector<std::pair<std::size_t, std::size_t>> highlights{};
			std::string										 highlight_label{};
			bool											 backward_differences = false;
	};

	enum class StepKind { explanation, spline_pieces, spline_evaluation };

	struct Step {
			std::string				   title;
			std::string				   text;
			std::optional<std::size_t> table = std::nullopt;
			StepKind				   kind	 = StepKind::explanation;
	};

	struct Result {
			std::vector<Step>	   steps;
			std::optional<double>  value, remainder, sse, mse, rmse;
			Numbers				   coefficients, nodes, values;
			std::optional<Numbers> roots;
			std::optional<Pairs>   intervals;
			Pairs				   curve;
			std::vector<Table>	   tables;
			Matrix				   spline_expansion;
	};

} // namespace pps
