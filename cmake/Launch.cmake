cmake_minimum_required(VERSION 3.31)
find_program(pps NAMES pps PATHS "${CMAKE_CURRENT_LIST_DIR}/../build"
    NO_DEFAULT_PATH REQUIRED)
if(SMOKE)
    execute_process(COMMAND "${pps}" --smoke-test TIMEOUT 20
        COMMAND_ERROR_IS_FATAL ANY)
else()
    execute_process(COMMAND "${pps}" COMMAND_ERROR_IS_FATAL ANY)
endif()
