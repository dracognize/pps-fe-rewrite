#include "linear_system.hpp"
#include "domain/numeric.hpp"
#include "domain/validation.hpp"
#include <Eigen/QR>

namespace pps::algorithms {
using Eigen::MatrixXd;
using Eigen::VectorXd;

VectorXd solve_system(const MatrixXd &matrix, const VectorXd &rhs, const std::string &singular_message) {
    require(matrix.allFinite() && rhs.allFinite(), "Hệ phương trình chứa số không hữu hạn.");
    const auto decomposition = matrix.colPivHouseholderQr();
    require(decomposition.rank() == matrix.cols(), singular_message);
    VectorXd solution = decomposition.solve(rhs);
    require(solution.allFinite(), "Không tính được nghiệm hữu hạn.");
    // Judge small QR residuals in the scale of each column. A small
    // coefficient multiplying a large basis function can still matter.
    const double magnitude = rhs.cwiseAbs().maxCoeff();
    for (Eigen::Index j = 0; j < solution.size(); ++j)
        solution[j] = clean_residual(solution[j], magnitude / matrix.col(j).cwiseAbs().maxCoeff());
    return solution;
}

Table augmented(const MatrixXd &matrix, const VectorXd &rhs, std::string title, Labels columns) {
    Table table{std::move(title), std::move(columns), {}};
    table.columns.push_back("B");
    for (Eigen::Index i = 0; i < matrix.rows(); ++i) {
        Numbers row;
        for (Eigen::Index j = 0; j < matrix.cols(); ++j)
            row.push_back(matrix(i, j));
        row.push_back(rhs[i]);
        table.rows.push_back(std::move(row));
    }
    return table;
}

} // namespace pps::algorithms
