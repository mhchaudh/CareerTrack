cmake_minimum_required(VERSION 3.20)
project(CareerTrack LANGUAGES CXX)

find_package(Drogon 1.9.11 CONFIG REQUIRED)
find_package(PostgreSQL REQUIRED)

add_executable(careertrack backend/src/main.cpp)
set_target_properties(careertrack PROPERTIES
    CXX_STANDARD 20
    CXX_STANDARD_REQUIRED ON
    CXX_EXTENSIONS OFF
)
target_link_libraries(careertrack PRIVATE Drogon::Drogon)
