cmake_minimum_required(VERSION 3.31)
if(CMAKE_HOST_SYSTEM_NAME STREQUAL "Linux")
    find_package(PkgConfig REQUIRED)
    pkg_check_modules(GTK REQUIRED
        gtk4>=4.12 libadwaita-1 json-glib-1.0 webkitgtk-6.0
    )
endif()
