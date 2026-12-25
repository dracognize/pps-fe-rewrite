#include "codec.hpp"

#include <nlohmann/json.hpp>
#include <utility>

namespace pps::wire {
using Json = nlohmann::json;

Json encode(const Result &result) {
    Json response = Json::object();
    if (result.value)
        response["value"] = *result.value;
    if (result.remainder)
        response["remainder"] = *result.remainder;
    if (result.sse)
        response["sse"] = *result.sse;
    if (result.mse)
        response["mse"] = *result.mse;
    if (result.rmse)
        response["rmse"] = *result.rmse;
    if (result.roots)
        response["roots"] = *result.roots;
    if (result.intervals)
        response["intervals"] = *result.intervals;
    if (!result.nodes.empty())
        response["nodes"] = result.nodes;
    if (!result.values.empty())
        response["values"] = result.values;
    if (!result.coefficients.empty())
        response["coefficients"] = result.coefficients;
    if (!result.curve.empty())
        response["curve"] = result.curve;
    if (!result.spline_expansion.empty())
        response["splineExpansion"] = result.spline_expansion;
    auto &tables = response["tables"] = Json::array();
    for (const auto &table : result.tables) {
        auto &item = tables.emplace_back(Json::object());
        item["title"] = table.title;
        item["columns"] = table.columns;
        item["highlightLabel"] = table.highlight_label;
        if (table.backward_differences)
            item["backwardDifferences"] = true;
        item["highlights"] = table.highlights;
        auto &rows = item["rows"] = table.rows;
        for (auto &row : rows)
            while (row.size() < table.columns.size())
                row.push_back(nullptr);
    }
    auto &steps = response["steps"] = Json::array();
    for (const auto &step : result.steps) {
        Json item{{"title", step.title}, {"text", step.text}};
        switch (step.kind) {
        case StepKind::explanation:
            break;
        case StepKind::spline_pieces:
            item["kind"] = "splinePieces";
            break;
        case StepKind::spline_evaluation:
            item["kind"] = "splineEvaluation";
            break;
        }
        if (step.table)
            item["table"] = *step.table;
        steps.push_back(std::move(item));
    }
    return response;
}

} // namespace pps::wire
