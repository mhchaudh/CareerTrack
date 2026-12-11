cmake_minimum_required(VERSION 3.20)
project(CareerTrack LANGUAGES CXX)

find_package(Drogon 1.9.11 CONFIG REQUIRED)
find_package(PostgreSQL REQUIRED)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(careertrack_database backend/src/database.cpp backend/src/repository.cpp)
target_include_directories(careertrack_database PUBLIC backend/src)
target_link_libraries(careertrack_database PUBLIC Drogon::Drogon PRIVATE PostgreSQL::PostgreSQL)

add_executable(careertrack backend/src/main.cpp)
target_link_libraries(careertrack PRIVATE careertrack_database)

option(BUILD_TESTING "Build PostgreSQL integration tests" OFF)
include(CTest)
if(BUILD_TESTING)
    add_executable(careertrack_database_test backend/tests/database_test.cpp)
    target_link_libraries(careertrack_database_test PRIVATE careertrack_database)
    add_test(NAME careertrack_database COMMAND careertrack_database_test)
    set_tests_properties(careertrack_database PROPERTIES TIMEOUT 45)
endif()
