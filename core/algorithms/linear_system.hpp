#pragma once

#include "domain/model.hpp"

#include <Eigen/Core>

namespace pps::algorithms {

	[[nodiscard]] Eigen::VectorXd solve_system(const Eigen::MatrixXd &matrix,
											   const Eigen::VectorXd &rhs,
											   const std::string	 &singular_message);
	[[nodiscard]] Table			  augmented(const Eigen::MatrixXd &matrix,
											const Eigen::VectorXd &rhs,
											std::string			   title,
											Labels				   columns);

} // namespace pps::algorithms
