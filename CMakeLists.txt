cmake_minimum_required(VERSION 3.31)
project(pps VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)
option(PPS_ENGINE_ONLY "Build only the typed C++ engine and its tests" OFF)
option(PPS_DESKTOP "Build the Saucer WebView with embedded frontend" ON)

find_package(Eigen3 3.4 REQUIRED NO_MODULE)
include(CTest)
add_subdirectory(core)
if(NOT PPS_ENGINE_ONLY)
    add_library(pps_bridge STATIC app/bridge.cpp)
    target_link_libraries(pps_bridge PRIVATE pps_core)
    target_include_directories(pps_bridge PUBLIC app)
    add_executable(pps-cli app/cli.cpp)
    target_link_libraries(pps-cli PRIVATE pps_bridge)
endif()

if(BUILD_TESTING)
    add_subdirectory(tests)
endif()

if(PPS_DESKTOP AND NOT PPS_ENGINE_ONLY)
    include(FetchContent)
    set(saucer_sha256
        d0f1bd3bdbbc37c2e15917c92a100400443eefec730564585d90e24fd632a03c
    )
    FetchContent_Declare(saucer
        URL https://codeload.github.com/saucer/saucer/tar.gz/refs/tags/v8.0.5
        URL_HASH "SHA256=${saucer_sha256}"
        EXCLUDE_FROM_ALL
    )
    FetchContent_MakeAvailable(saucer)
    find_program(NPM_EXECUTABLE NAMES npm npm.cmd REQUIRED)
    find_program(NODE_EXECUTABLE node REQUIRED)
    set(web_dir "${CMAKE_CURRENT_SOURCE_DIR}/web")
    file(GLOB_RECURSE web_sources CONFIGURE_DEPENDS "${web_dir}/src/*")
    set(assets "${CMAKE_CURRENT_BINARY_DIR}/assets.cpp")
    add_custom_command(OUTPUT "${assets}"
        COMMAND "${NPM_EXECUTABLE}" run build
        COMMAND "${NODE_EXECUTABLE}" embed.mjs "${assets}"
        WORKING_DIRECTORY "${web_dir}"
        DEPENDS
            ${web_sources}
            web/index.html
            web/package.json
            web/package-lock.json
            web/vite.config.ts
            web/tsconfig.json
            web/embed.mjs
        COMMENT "Building React and embedding assets for Saucer"
        VERBATIM
    )
    add_executable(pps app/main.cpp "${assets}")
    target_link_libraries(pps PRIVATE pps_bridge saucer::saucer)
endif()
