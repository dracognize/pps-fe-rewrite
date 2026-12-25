add_executable(pps_commands commands.cpp)
target_link_libraries(pps_commands PRIVATE pps_engine)
add_test(NAME pps.commands COMMAND pps_commands)

if(PPS_ENGINE_ONLY)
    return()
endif()

add_executable(pps_regression regression.cpp)
target_link_libraries(pps_regression PRIVATE pps_core pps_bridge)
target_compile_features(pps_regression PRIVATE cxx_std_23)

foreach(suite IN ITEMS
    interpolation
    inverse
    intervals
    splines
    fitting
    polynomials
    validation
    contract
)
    add_test(NAME pps.${suite} COMMAND pps_regression ${suite})
    set_tests_properties(pps.${suite} PROPERTIES TIMEOUT 15)
endforeach()
