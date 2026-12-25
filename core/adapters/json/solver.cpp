#include "solver.hpp"
#include "application/solve.hpp"
#include "codec.hpp"

#include <nlohmann/json.hpp>
#include <stdexcept>

namespace pps {

nlohmann::json solve(const nlohmann::json &request) {
    try {
        return wire::encode(execute(wire::decode(request)));
    } catch (const nlohmann::json::exception &) {
        throw std::invalid_argument("Cấu trúc dữ liệu đầu vào không hợp lệ.");
    }
}

} // namespace pps
