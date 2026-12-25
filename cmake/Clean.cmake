cmake_minimum_required(VERSION 3.31)
# Expand build* independently of the host shell. Skip tracked paths.
get_filename_component(root "${CMAKE_CURRENT_LIST_DIR}/.." ABSOLUTE)
file(GLOB outputs RELATIVE "${root}" "${root}/build*")
foreach(path IN LISTS outputs)
    if(NOT path MATCHES "^build[^/]*$")
        continue()
    endif()
    execute_process(
        COMMAND git --literal-pathspecs ls-files -- "${path}"
        WORKING_DIRECTORY "${root}"
        OUTPUT_VARIABLE tracked
        COMMAND_ERROR_IS_FATAL ANY
    )
    if(tracked STREQUAL "")
        execute_process(
            COMMAND "${CMAKE_COMMAND}" -E rm -rf "${root}/${path}"
            COMMAND_ERROR_IS_FATAL ANY
        )
    endif()
endforeach()
