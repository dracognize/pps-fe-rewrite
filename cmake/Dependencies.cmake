include(FetchContent)

# Eigen 5 uses a different package version compatibility policy.
find_package(Eigen3 3.4 QUIET CONFIG)
if(NOT TARGET Eigen3::Eigen)
    find_package(Eigen3 5 QUIET CONFIG)
endif()
if(NOT TARGET Eigen3::Eigen)
    set(eigen_url https://gitlab.com/libeigen/eigen/-/archive/3.4.0)
    set(eigen_hash
        8586084f71f9bde545ee7fa6d00288b264a2b7ac3607b974e54d13e7162c1c72
    )
    # Only use headers. Skip Eigen's own project, tests and benchmarks.
    FetchContent_Declare(eigen
        URL "${eigen_url}/eigen-3.4.0.tar.gz"
        URL_HASH "SHA256=${eigen_hash}"
        SOURCE_SUBDIR Eigen
    )
    FetchContent_MakeAvailable(eigen)
    add_library(Eigen3::Eigen INTERFACE IMPORTED)
    target_include_directories(Eigen3::Eigen INTERFACE "${eigen_SOURCE_DIR}")
endif()

if(PPS_ENGINE_ONLY)
    return()
endif()

# FIND_PACKAGE_ARGS tries the installed config before downloading sources.
set(json_hash
    0d8ef5af7f9794e3263480193c491549b2ba6cc74bb018906202ada498a79406
)
FetchContent_Declare(nlohmann_json
    URL https://codeload.github.com/nlohmann/json/tar.gz/refs/tags/v3.11.3
    URL_HASH "SHA256=${json_hash}"
    EXCLUDE_FROM_ALL
    FIND_PACKAGE_ARGS 3.11 CONFIG
)
FetchContent_MakeAvailable(nlohmann_json)

if(PPS_DESKTOP)
    option(saucer_prefer_remote "Prefer remote Saucer dependencies" OFF)
    set(saucer_sha256
        d0f1bd3bdbbc37c2e15917c92a100400443eefec730564585d90e24fd632a03c
    )
    FetchContent_Declare(saucer
        URL https://codeload.github.com/saucer/saucer/tar.gz/refs/tags/v8.0.5
        URL_HASH "SHA256=${saucer_sha256}"
        EXCLUDE_FROM_ALL
        FIND_PACKAGE_ARGS 8.0.5...<9 CONFIG
    )
    FetchContent_MakeAvailable(saucer)
endif()
