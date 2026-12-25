# PPS · Phương pháp số

PPS giúp bạn xem từng bước giải của [27 phép tính](docs/algo/README.md) ngay cả khi ngoại tuyến.

## Chạy trên Linux và Windows

```sh
mise run setup
mise launch
```

Dùng `mise dev` khi sửa giao diện. Trên Windows, chạy trong Developer PowerShell nếu dùng MSVC.

- `mise clean` xóa các tệp và thư mục `build*` ở gốc dự án, kể cả kho Git trong `build/_deps`. Các đường dẫn có mã được Git theo dõi được giữ lại.
- `mise fresh` xóa mọi thứ Git bỏ qua, kể cả kho Git lồng, `.env` và cấu hình cá nhân. Xem trước bằng `git clean -nffdX`.

<details>
<summary>Yêu cầu hệ thống và cách build trực tiếp bằng CMake</summary>

- C++23 với `std::format`, CMake 3.31+, Ninja
- Node.js 22 (từ 22.13) hoặc 24 trở lên và npm
- Riêng Linux cần pkg-config và các gói phát triển GTK 4.12+, libadwaita-1, json-glib-1.0, webkitgtk-6.0

CMake tìm Eigen, nlohmann_json và Saucer trên máy trước. Nếu thiếu phiên bản tương thích, CMake sẽ tự tải khi cấu hình.

```sh
npm ci --prefix web
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j 3
cmake -P cmake/Launch.cmake
```

</details>

[Backend C++](docs/backend.md) · [Giấy phép MIT](LICENSE) · [Giấy phép bên thứ ba](docs/licenses/README.md)
