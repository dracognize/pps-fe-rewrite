#include "expression.hpp"

#include <charconv>
#include <cmath>
#include <numbers>
#include <stdexcept>
#include <string>
#include <utility>

namespace pps {
namespace {

// Same grammar as pps-front-end. Parse once, then evaluate at every sample.
// Expressions cannot read files or invoke functions outside the list below.
class ExpressionParser {
  public:
    explicit ExpressionParser(std::string_view source) : source_(source) {}

    Function parse() {
        if (source_.size() > 256)
            fail("biểu thức dài quá 256 ký tự");
        auto result = expression(0);
        if (position_ != source_.size())
            fail("thừa ký tự hoặc thiếu phép nhân *");
        return result;
    }

  private:
    [[noreturn]] void fail(std::string_view message) const {
        throw std::invalid_argument("Hàm cơ sở ở cột " + std::to_string(position_ + 1) + " — " +
                                    std::string(message) + ".");
    }

    bool take(char token) {
        while (position_ < source_.size() && std::string_view{" \r\n\t"}.contains(source_[position_]))
            ++position_;
        if (position_ == source_.size() || source_[position_] != token)
            return false;
        ++position_;
        return true;
    }

    // Precedence climbing. ^ associates to the right and binds more tightly than unary -.
    Function expression(int minimum, int depth = 0) {
        if (depth > 48)
            fail("quá nhiều cấp lồng nhau");
        Function left = operand(depth);
        for (;;) {
            if (position_ == source_.size())
                return left;
            const auto next = source_.find_first_not_of(" \r\n\t", position_);
            if (next == std::string_view::npos) {
                position_ = source_.size();
                return left;
            }
            position_ = next;
            const char op = source_[position_];
            const int precedence = priority(op);
            if (precedence < minimum)
                return left;
            ++position_;
            auto right = expression(precedence + (op == '^' ? 0 : 1), depth + 1);
            left = [lhs = std::move(left), rhs = std::move(right), op](double x) {
                const double a = lhs(x), b = rhs(x);
                switch (op) {
                case '+':
                    return a + b;
                case '-':
                    return a - b;
                case '*':
                    return a * b;
                case '/':
                    if (b == 0)
                        throw std::domain_error("Hàm cơ sở chia cho 0.");
                    return a / b;
                default:
                    return std::pow(a, b);
                }
            };
        }
    }

    static constexpr int priority(char op) noexcept {
        switch (op) {
        case '+':
        case '-':
            return 1;
        case '*':
        case '/':
            return 2;
        case '^':
            return 3;
        default:
            return -1;
        }
    }

    Function argument(int depth) {
        auto inner = expression(0, depth + 1);
        if (!take(')'))
            fail("thiếu dấu )");
        return inner;
    }

    Function operand(int depth) {
        if (take('+'))
            return expression(3, depth + 1);
        if (take('-'))
            return [arg = expression(3, depth + 1)](double x) { return -arg(x); };
        if (take('('))
            return argument(depth);
        if (position_ == source_.size())
            fail("thiếu toán hạng");
        const auto start = position_;
        if (source_[start] >= 'a' && source_[start] <= 'z') {
            while (position_ < source_.size() &&
                   std::string_view{"abcdefghijklmnopqrstuvwxyz0123456789"}.contains(source_[position_]))
                ++position_;
            const auto name = source_.substr(start, position_ - start);
            if (name == "x")
                return [](double x) { return x; };
            if (name == "pi")
                return [](double) { return std::numbers::pi; };
            if (name == "e")
                return [](double) { return std::numbers::e; };
            using Unary = double (*)(double);
            static constexpr std::pair<std::string_view, Unary> functions[] = {
                {"sin", std::sin}, {"cos", std::cos},     {"tan", std::tan},   {"exp", std::exp},
                {"log", std::log}, {"log10", std::log10}, {"sqrt", std::sqrt}, {"abs", std::abs}};
            for (const auto &[symbol, function] : functions) {
                if (symbol != name)
                    continue;
                if (!take('('))
                    fail("thiếu dấu ( sau tên hàm");
                return [fn = function, arg = argument(depth)](double x) { return fn(arg(x)); };
            }
            fail("tên hàm hoặc biến không hợp lệ");
        }
        double value{};
        const auto [end, error] =
            std::from_chars(source_.data() + start, source_.data() + source_.size(), value);
        if (error != std::errc{} || !std::isfinite(value))
            fail("cần một số hoặc biến x");
        position_ = static_cast<std::size_t>(end - source_.data());
        return [value](double) { return value; };
    }

    std::string_view source_;
    std::size_t position_{};
};

} // namespace

Function compile_expression(std::string_view source) {
    return ExpressionParser(source).parse();
}

} // namespace pps
