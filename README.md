# PPS · Phương pháp số

PPS giúp bạn xem từng bước giải của [27 phép tính](docs/algo/README.md) ngay cả khi ngoại tuyến.

## Chạy trên Linux

```sh
mise run setup
mise run run
```

Dùng `mise run dev` khi sửa giao diện. Gõ `mise tasks` để xem các lệnh khác.

<details>
<summary>Yêu cầu hệ thống và cách build trực tiếp bằng CMake</summary>

- C++23 với `std::format`, CMake 3.31+, Ninja, Eigen 3.4+ và nlohmann_json 3.11+
- Node.js 22 (từ 22.13) hoặc 24 trở lên và npm
- pkg-config và các gói phát triển GTK 4.12+, libadwaita-1, json-glib-1.0, webkitgtk-6.0

```sh
npm ci --prefix web
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j 3
./build/pps
```

</details>

[Backend C++](docs/backend.md) · [Giấy phép MIT](LICENSE) · [Giấy phép bên thứ ba](docs/licenses/README.md)
