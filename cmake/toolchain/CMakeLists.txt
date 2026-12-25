cmake_minimum_required(VERSION 3.31)
project(pps_toolchain LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
include(CheckCXXSourceCompiles)
check_cxx_source_compiles([=[
    #include <format>
    int main() { return std::format("{}", 23).empty(); }
]=] PPS_HAS_FORMAT)
if(NOT PPS_HAS_FORMAT)
    message(FATAL_ERROR "PPS requires C++23 with std::format")
endif()
