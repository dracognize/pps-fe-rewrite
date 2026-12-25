#include "bridge.hpp"
#include <iostream>
#include <string>

int main() {
    for (std::string line; std::getline(std::cin, line);) {
        std::cout << pps::dispatch(line) << '\n' << std::flush;
    }
    return std::cin.bad() ? 1 : 0;
}
