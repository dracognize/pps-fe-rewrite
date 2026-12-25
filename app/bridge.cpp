#include "bridge.hpp"
#include "solver.hpp"

#include <stdexcept>

namespace pps {

std::string dispatch(std::string_view input) {
    using Json = nlohmann::json;
    constexpr std::size_t maximum_bytes = 65536;
    try {
        if (input.size() > maximum_bytes) throw std::invalid_argument("Dữ liệu vượt quá 64 KiB.");
        const auto request = Json::parse(input, [](int depth, Json::parse_event_t, Json&) {
            if (depth > 8) throw std::invalid_argument("Cấu trúc JSON lồng quá nhiều cấp.");
            return true;
        });
        return Json{{"result", solve(request)}}.dump();
    } catch (const Json::exception&) {
        return Json{{"error", "Dữ liệu JSON không hợp lệ."}}.dump();
    } catch (const std::exception& error) {
        return Json{{"error", error.what()}}.dump(-1, ' ', false, Json::error_handler_t::replace);
    }
}

} // namespace pps
