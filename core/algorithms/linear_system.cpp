#include "linear_system.hpp"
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
