function(configure_pps_library target)
    target_compile_features(${target} PUBLIC cxx_std_23)
    target_include_directories(${target} PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}")
    if(MSVC)
        target_compile_options(${target} PRIVATE /W4 /utf-8)
    else()
        target_compile_options(${target} PRIVATE -Wall -Wextra -Wpedantic)
    endif()
endfunction()

# The C++ engine is independent of JSON and Saucer.
add_library(pps_engine STATIC
    application/solve.cpp
    domain/validation.cpp
    algorithms/common.cpp
    algorithms/expression.cpp
    algorithms/polynomial.cpp
    algorithms/interpolation.cpp
    algorithms/intervals.cpp
    algorithms/fitting.cpp
    algorithms/spline.cpp
    algorithms/linear_system.cpp
)
target_link_libraries(pps_engine PRIVATE Eigen3::Eigen)
configure_pps_library(pps_engine)

if(PPS_ENGINE_ONLY)
    return()
endif()

find_package(nlohmann_json 3.11 REQUIRED)
# Keep pps_core and pps::solve(json) compatible with existing callers.
add_library(pps_core STATIC
    adapters/json/solver.cpp
    adapters/json/decode.cpp
    adapters/json/encode.cpp
)
target_link_libraries(pps_core
    PUBLIC nlohmann_json::nlohmann_json
    PRIVATE pps_engine
)
configure_pps_library(pps_core)
