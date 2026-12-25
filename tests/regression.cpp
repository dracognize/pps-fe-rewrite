#include <bridge.hpp>
#include <nlohmann/json.hpp>
#include <solver.hpp>

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <source_location>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace {
using nlohmann::json;

void check(bool condition, const std::string& message,
           std::source_location location = std::source_location::current()) {
    if (!condition)
        throw std::runtime_error("line " + std::to_string(location.line()) + ": " + message);
}

void near(const json& actual, double expected,
          std::source_location location = std::source_location::current()) {
    constexpr double tolerance = 1e-9;
    check(actual.is_number() &&
              std::abs(actual.get<double>() - expected) <= tolerance * std::max(1.0, std::abs(expected)),
          "expected " + json(expected).dump() + ", got " + actual.dump(), location);
}

void numbers(const json& actual, const std::vector<double>& expected,
             std::source_location location = std::source_location::current()) {
    check(actual.is_array() && actual.size() == expected.size(),
          "expected " + json(expected).dump() + ", got " + actual.dump(), location);
    for (std::size_t i = 0; i < expected.size(); ++i)
        near(actual.at(i), expected[i], location);
}

json solve(const json& request) {
    const auto result = pps::solve(request);
    const auto& steps = result.at("steps");
    const auto& tables = result.at("tables");
    check(steps.is_array() && !steps.empty() && tables.is_array(), "missing derivation");
    for (const auto& step : steps) {
        for (const auto key : {"title", "text"})
            check(!step.at(key).get_ref<const std::string&>().empty(), "empty step field");
        if (step.contains("table")) {
            const auto& index = step.at("table");
            check(index.is_number_integer() && index.get<std::size_t>() < tables.size(),
                  "step references unknown table");
        }
    }
    for (const auto& table : tables) {
        check(!table.at("title").get_ref<const std::string&>().empty(), "missing table title");
        const auto& columns = table.at("columns");
        const auto& rows = table.at("rows");
        check(columns.is_array() && !columns.empty(), "missing columns");
        check(rows.is_array(), "missing rows");
        for (const auto& row : rows)
            check(row.is_array() && row.size() == columns.size(), "ragged table");
        const auto& marks = table.at("highlights");
        const auto& label = table.at("highlightLabel").get_ref<const std::string&>();
        check(marks.is_array() && (marks.empty() || !label.empty()), "invalid highlight legend");
        for (const auto& cell : marks) {
            check(cell.is_array() && cell.size() == 2 && cell[0].is_number_integer() &&
                      cell[1].is_number_integer(), "invalid cell coordinates");
            check(rows.at(cell[0].get<std::size_t>()).at(cell[1].get<std::size_t>()).is_number(),
                  "highlighted empty cell");
        }
    }
    return result;
}

void contract() {
    // The CLI and Saucer both wrap the public solver in the same JSON envelope.
    const json request{{"op", "newton_backward"}, {"nodes", {0, 2, 5}}, {"values", {1, 5, 26}}, {"x", 3}};
    const auto result = solve(request);
    near(result.at("value"), 10);
    numbers(result.at("coefficients"), {1, 0, 1});
    check(result.at("steps").front().at("table") == 0, "missing initial difference table");
    const auto& differences = result.at("tables").front();
    check(differences.at("rows") == json{{0, 1, 2, 1}, {2, 5, 7, nullptr}, {5, 26, nullptr, nullptr}},
          "zero and missing triangular cells must remain distinct");
    check(differences.at("highlights") == json{{2, 1}, {1, 2}, {0, 3}}, "wrong backward diagonal");
    auto midpoint = request;
    midpoint.erase("x");
    near(solve(midpoint).at("value"), 7.25);

    const auto expect_error = [](std::string_view line) {
        const auto reply = json::parse(pps::dispatch(line));
        check(reply.is_object() && reply.size() == 1 &&
                  !reply.at("error").get_ref<const std::string&>().empty(), "expected error envelope");
    };
    expect_error("{");
    expect_error(R"({"op":false})");
    expect_error(R"({"op":"evaluate","x":2,"a":[]})");
    expect_error(R"({"op":"evaluate","x":10,"a":[0,1e308]})");
    expect_error(R"({"op":"evaluate","x":2,"a":[1],"extra":[[[[[[[[[[0]]]]]]]]]]})");
    auto line = request.dump();
    line.resize(65536, ' ');
    expect_error(line + ' ');
    check(json::parse(pps::dispatch(line)) == json{{"result", result}}, "valid request after errors");

    const auto empty = solve({{"op", "inverse"}, {"method", "forward"}, {"nodes", {0, 1}},
                              {"values", {2, 3}}, {"target", 4}, {"count", 2}});
    check(empty.at("roots") == json::array() && empty.at("intervals") == json::array(),
          "missing roots must serialize as empty arrays");
    const auto division = solve({{"op", "divide"}, {"a", {-1, 0, 1}}, {"b", {-1, 1}}});
    near(division.at("remainder"), 0);
    check(!division.contains("value"), "division should omit unrelated scalar result");
    const auto fit = solve({{"op", "fit"}, {"nodes", {-1, 1}}, {"values", {-1, 1}},
                            {"basis", {"1/x"}}, {"x", 1}});
    near(fit.at("value"), 1);
    check(!fit.contains("curve"), "singular graph must be omitted");
}

void rejected(const json& request, std::source_location location = std::source_location::current()) {
    try {
        static_cast<void>(pps::solve(request));
    } catch (const std::exception& error) {
        check(!std::string_view(error.what()).empty(), "empty diagnostic", location);
        return;
    }
    check(false, "accepted invalid input " + request.dump(), location);
}

// Nonzero origin and nonunit step distinguish coefficients in x from those in normalized t.
// Use the highest admissible term to catch incorrect central-difference indexing.
void interpolation() {
    const auto linear = solve({{"op", "newton_forward"}, {"nodes", {0, 1, 2, 3}},
                               {"values", {0.1, 0.2, 0.3, 0.4}}, {"x", 1.5}});
    const auto& rows = linear.at("tables").front().at("rows");
    check(rows[0][3] == 0 && rows[1][3] == 0 && rows[0][4] == 0,
          "roundoff in decimal linear data must not create higher differences");
    for (const std::string_view method :
         {"newton_forward", "newton_backward", "lagrange", "newton_equal_forward",
          "newton_equal_backward", "gauss1", "gauss2", "stirling", "bessel"}) {
        std::cout << method << '\n';
        const bool even = method == "bessel";
        const auto polynomial = [even](double x) {
            return 1 - 2 * x + 3 * x * x - x * x * x + std::pow(x, 4) / 8 +
                   (even ? std::pow(x, 5) / 16 : 0);
        };
        std::vector<double> nodes{2, 4, 6, 8, 10};
        std::vector<double> coefficients{1, -2, 3, -1, 0.125};
        if (even) {
            nodes.push_back(12);
            coefficients.push_back(0.0625);
        }
        if (method == "lagrange" || method == "newton_forward" || method == "newton_backward")
            nodes[2] = 5.5;
        std::vector<double> values;
        for (const auto x : nodes)
            values.push_back(polynomial(x));
        constexpr auto query = 5.25;
        const auto result = solve({{"op", method}, {"nodes", nodes}, {"values", values}, {"x", query}});
        near(result.at("value"), polynomial(query));
        numbers(result.at("coefficients"), coefficients);
        check(!result.at("tables").empty(), "missing computation steps");
        const auto& curve = result.at("curve");
        check(curve.size() > 2, "missing sampled curve");
        near(curve.front().at(0), nodes.front());
        near(curve.back().at(0), nodes.back());
        for (const auto& point : curve)
            near(point.at(1), polynomial(point.at(0).get<double>()));
    }
}

void inverse() {
    json request{{"op", "inverse"},
                 {"nodes", {1, 2, 3, 4, 5}},
                 {"values", {6, 4, 2, 4, 6}},
                 {"target", 3.25},
                 {"count", 3}};
    for (const auto method : {"forward", "backward", "lagrange"}) {
        request["method"] = method;
        numbers(solve(request).at("roots"), {2.375, 3.625});
    }
    request["target"] = 2;
    numbers(solve(request).at("roots"), {3}); // shared endpoint
    request["values"] = {4, 2, 2, 2, 4};
    numbers(solve(request).at("roots"), {2, 3, 4}); // plateau, including interior sample

    // Inverse iteration must convert t back to the x-axis, even when y0 differs from x0.
    json iteration{{"op", "inverse_iteration"},    {"nodes", {10, 12, 14, 16, 18}},
                   {"values", {3, 7, 11, 15, 19}}, {"count", 3},
                   {"tolerance", 1e-12},           {"target", 5}};
    numbers(solve(iteration).at("roots"), {11});
    iteration["target"] = 18;
    numbers(solve(iteration).at("roots"), {17.5});
    iteration["values"] = {100, 144, 196, 256, 324};
    iteration["target"] = 120;
    numbers(solve(iteration).at("roots"), {std::sqrt(120.0)});
}

void intervals() {
    const auto chebyshev = solve({{"op", "chebyshev"}, {"lower", 1}, {"upper", 5}, {"count", 3}});
    numbers(chebyshev.at("nodes"), {3 - std::sqrt(3.0), 3, 3 + std::sqrt(3.0)});
    const auto centered = solve({{"op", "chebyshev"}, {"lower", -1}, {"upper", 1}, {"count", 3}});
    check(centered.at("nodes").at(1) == 0 && centered.at("tables").at(0).at("rows").at(1).at(1) == 0,
          "the middle Chebyshev node must be exactly zero in both the answer and the table");
    const auto selection = solve({{"op", "select"},
                                  {"nodes", {0, 1, 4, 8, 10}},
                                  {"values", {2, 3, 4, 5, 6}},
                                  {"x", 9.5},
                                  {"count", 3}});
    numbers(selection.at("nodes"), {4, 8, 10});
    numbers(selection.at("values"), {4, 5, 6});
    const auto equal = solve({{"op", "select_equal"},
                              {"nodes", {0, 0.1, 0.2, 0.3, 0.4, 0.5}},
                              {"values", {0, 1, 2, 3, 4, 5}},
                              {"x", 0.3},
                              {"count", 3}});
    numbers(equal.at("nodes"), {0.2, 0.3, 0.4}); // 0.3 / 0.1 can round below 3
    numbers(equal.at("values"), {2, 3, 4});

    json data{{"op", "monotonic"}, {"nodes", {1, 2, 3, 4, 5, 6, 7}}, {"values", {0, 1, 2, 2, 1, 3, 4}}};
    check(solve(data).at("intervals") == json{{1, 3}, {4, 5}, {5, 7}}, "wrong monotone branches");
    data["op"] = "isolating";
    data["target"] = 2.5;
    check(solve(data).at("intervals") == json{{5, 7}}, "wrong isolating interval");
}

void splines() {
    near(solve({{"op", "spline_linear"}, {"nodes", {0, 1, 4}}, {"values", {4, 0, 6}}, {"x", 2}})
             .at("value"),
         2);
    const auto quadratic = solve({{"op", "spline_quadratic"},
                                  {"nodes", {0, 1, 3}},
                                  {"values", {0, 1, 9}},
                                  {"alpha", 1},
                                  {"beta", 1},
                                  {"gamma", 6},
                                  {"x", 2.5}});
    near(quadratic.at("value"), 6.25);
    // Legacy PPS row order is S''(x0), S'(xn), S'(x0), S''(xn), right-hand side.
    const auto natural = solve({{"op", "spline_cubic"},
                                {"nodes", {0, 1, 2}},
                                {"values", {0, 1, 0}},
                                {"x", 0.5},
                                {"boundary", {{1, 0, 0, 0, 0}, {0, 0, 0, 1, 0}}}});
    near(natural.at("value"), 11.0 / 16);
    // A clamped cubic with exact endpoint slopes must reproduce x^3 across all segments.
    json clamped{{"op", "spline_cubic"},
                 {"nodes", {0, 1, 3, 4}},
                 {"values", {0, 1, 27, 64}},
                 {"boundary", {{0, 0, 1, 0, 0}, {0, 1, 0, 0, 48}}}};
    for (const double x : {0.0, 0.5, 1.0, 2.25, 3.25, 4.0}) {
        clamped["x"] = x;
        near(solve(clamped).at("value"), x * x * x);
    }
}

void fitting() {
    const auto line =
        solve({{"op", "fit_linear"}, {"nodes", {0, 1, 2}}, {"values", {1, 2, 4}}, {"x", 1}});
    numbers(line.at("coefficients"), {5.0 / 6, 1.5});
    near(line.at("value"), 7.0 / 3);
    near(line.at("sse"), 1.0 / 6);
    near(line.at("mse"), 1.0 / 18);
    near(line.at("rmse"), std::sqrt(1.0 / 18));
    const auto quadratic =
        solve({{"op", "fit_quadratic"}, {"nodes", {-1, 0, 1, 2}}, {"values", {6, 1, 2, 9}}, {"x", 0.5}});
    numbers(quadratic.at("coefficients"), {1, -2, 3});
    near(quadratic.at("value"), 0.75);
    near(quadratic.at("rmse"), 0);

    json custom{{"op", "fit"},
                {"nodes", {0, 1, 2, 3}},
                {"values", {2, 5, 2, -1}},
                {"basis", {"1", "sin(pi * x / 2)"}},
                {"x", 0.5}};
    const auto sine = solve(custom);
    numbers(sine.at("coefficients"), {2, 3});
    near(sine.at("value"), 2 + 3 / std::sqrt(2.0));
    custom["basis"] = {"1", "-x^2"};
    custom["values"] = {1, -1, -7, -17};
    numbers(solve(custom).at("coefficients"), {1, 2}); // unary minus follows exponentiation
}

void polynomials() {
    near(solve({{"op", "evaluate"}, {"a", {1, -2, 3}}, {"x", -2}}).at("value"), 17);
    const auto product = solve({{"op", "multiply"}, {"a", {1, -2, 3}}, {"b", {-3, 2}}});
    numbers(product.at("coefficients"), {-3, 8, -13, 6});
    const auto quotient = solve({{"op", "divide"}, {"a", {1, -2, 3}}, {"b", {-3, 2}}});
    numbers(quotient.at("coefficients"), {1.25, 1.5});
    near(quotient.at("remainder"), 4.75);

    // A(x) = 0.3 (x + 0.1). The fused subtraction leaves a rounding residue.
    const auto exact = solve({{"op", "divide"}, {"a", {0.03, 0.3}}, {"b", {0.1, 1}}});
    check(exact.at("remainder") == 0 && exact.at("steps").back().at("text") == "R = 0",
          "an exact division should show zero in the result and the derivation");
    const auto tiny = solve({{"op", "divide"}, {"a", {1e-14, 3e-14}}, {"b", {0, 1}}});
    check(tiny.at("remainder") == 1e-14 && tiny.at("coefficients").at(0) == 3e-14,
          "division by x must preserve genuinely small coefficients");

    json derivative{{"op", "derivative"}, {"a", {1, -2, 3, -4}}, {"x", 2}, {"order", 2}};
    near(solve(derivative).at("value"), -42);
    derivative["order"] = 4;
    near(solve(derivative).at("value"), 0);
    const auto nodes = solve({{"op", "node_polynomial"}, {"nodes", {2, 3}}, {"power", 2}});
    numbers(nodes.at("coefficients"), {6, 0, -5, 0, 1});
}

void validation() {
    rejected({{"op", "unknown"}});
    rejected({{"op", "evaluate"}, {"a", {1, 2}}});
    rejected({{"op", "evaluate"}, {"a", {1, 2}}, {"x", std::numeric_limits<double>::infinity()}});
    rejected({{"op", "evaluate"}, {"a", {0, 1e308}}, {"x", 10}});
    rejected({{"op", "divide"}, {"a", {1, 2}}, {"b", {1, 0}}});
    rejected({{"op", "derivative"}, {"a", {2, 3}}, {"x", 1}, {"order", -1}});
    rejected({{"op", "node_polynomial"}, {"nodes", {1, 2}}, {"power", 0}});
    for (const double count : {0.0, 2.5, 1e9})
        rejected({{"op", "chebyshev"}, {"lower", 0}, {"upper", 3}, {"count", count}});
    rejected({{"op", "lagrange"}, {"nodes", {0, 0, 2}}, {"values", {1, 2, 3}}});
    rejected({{"op", "newton_forward"}, {"nodes", {0, 2, 3}}, {"values", {1, 2}}});
    rejected({{"op", "newton_equal_backward"}, {"nodes", {0, 1, 3}}, {"values", {1, 2, 3}}});
    rejected({{"op", "bessel"}, {"nodes", {0, 1, 2}}, {"values", {1, 2, 3}}});
    for (const auto method : {"stirling", "gauss1", "gauss2"})
        rejected({{"op", method}, {"nodes", {0, 1, 2, 3}}, {"values", {1, 2, 3, 4}}});
    rejected({{"op", "select"}, {"nodes", {0, 1}}, {"values", {2, 3}}, {"count", 3}, {"x", 0}});
    rejected({{"op", "inverse_iteration"},
              {"nodes", {0, 1}},
              {"values", {2, 3}},
              {"target", 2.5},
              {"count", 2},
              {"tolerance", 0}});
    rejected({{"op", "spline_quadratic"},
              {"nodes", {0, 1, 2}},
              {"values", {2, 1, 0}},
              {"alpha", 1},
              {"beta", -1},
              {"gamma", 0}});
    rejected({{"op", "spline_cubic"},
              {"nodes", {0, 1, 2}},
              {"values", {0, 1, 0}},
              {"boundary", {{1, 0, 0, 0, 0}, {1, 0, 0, 0, 0}}}});
    for (const auto expression : {"1", "sin(", "sqrt(-1)", "1/x", "unknown(x)"})
        rejected(
            {{"op", "fit"}, {"nodes", {0, 1, 2}}, {"values", {1, 2, 3}}, {"basis", {"1", expression}}});
}
} // namespace

int main(int argc, char** argv) {
    struct Suite {
        std::string_view name;
        void (*run)();
    };
    constexpr Suite suites[] = {{"interpolation", interpolation},
                                {"inverse", inverse},
                                {"intervals", intervals},
                                {"splines", splines},
                                {"fitting", fitting},
                                {"polynomials", polynomials},
                                {"validation", validation},
                                {"contract", contract}};
    if (argc == 2) {
        for (const auto& suite : suites) {
            if (suite.name != argv[1])
                continue;
            try {
                suite.run();
                return EXIT_SUCCESS;
            } catch (const std::exception& error) {
                std::cerr << suite.name << ": " << error.what() << '\n';
                return EXIT_FAILURE;
            }
        }
    }
    std::cerr << "Provide one test suite name. Use ctest to run all suites.\n";
    return EXIT_FAILURE;
}
