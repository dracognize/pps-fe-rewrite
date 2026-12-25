# PPS · Phương pháp số

Ứng dụng desktop tra cứu lời giải của 27 phép tính trong PPS. Mở một phương pháp, nhập bảng điểm hoặc dán hai cột x và y vào ô đầu tiên. Nhấn **Ctrl Enter** để đọc lời giải từ đầu. **Ctrl K** tìm phương pháp có hoặc không dấu. Nút sao chép cạnh tên bước lấy bảng dưới dạng TSV, nút trên thanh Lời giải lấy toàn bộ bài. Lịch sử giữ 20 bài gần nhất trong phiên.

Thanh điều hướng có sáu nhóm phương pháp. Mở một nhóm, dùng phím mũi tên để di chuyển rồi nhấn Enter. Hai nút bên cạnh tiêu đề chuyển phương pháp trong cùng nhóm. Trong lời giải, bấm **1–9** để nhảy tới bước tương ứng hoặc chọn số bước trên thanh công cụ. Phím số vẫn dùng để nhập dữ liệu khi đang ở ô nhập.

Ứng dụng desktop mở toàn màn hình. Nhấn **F11** để bật hoặc tắt, **Esc** để thoát toàn màn hình.

**Ctrl B** hoặc nút cạnh nhóm phương pháp ẩn và mở lại vùng nhập liệu. Khi ẩn vùng nhập liệu, cỡ chữ và số trong bảng tăng nhẹ. Khi đọc toàn chiều rộng, bấm tên phương pháp trên thanh công cụ để chọn bài khác. Kéo cửa sổ bằng logo PPS hoặc khoảng trống trên thanh công cụ. Nhấp đúp tại đó để phóng to hoặc khôi phục cửa sổ.

Các cột số căn theo dấu thập phân. Trong bảng sai phân, cột vàng ghi mốc và các ô hồng có gạch dưới cho biết giá trị dùng để lấy hệ số. Với Stirling hoặc Bessel, lấy trung bình nếu có hai ô được đánh dấu trong cùng cột. Newton lùi đọc theo đường chéo do bảng được xếp theo chiều tiến.

Với spline, các bước `splinePieces` và `splineEvaluation` hiển thị bằng MathML với font STIX Two Math nhúng trong ứng dụng. Hệ số nằm trong bảng đầu tiên theo bậc tăng dần của t = x − xᵢ. Tại mốc chung, dùng đoạn bên phải, trừ mốc cuối. Lệnh sao chép giữ chỉ số đoạn ở dạng ký tự Unicode.

Hình 3D ở tiêu đề minh họa từng phương pháp. Trên tam giác sai phân, các nút vàng chỉ đường lấy hệ số. Tab **Đồ thị** vẽ từ dữ liệu và đường cong do C++ tính. Các số trên màn hình được làm tròn để đọc, bảng sao chép giữ các giá trị số do backend trả về.

## Bố cục và chuyển động

Thanh trên chia ba vùng theo cách tổ chức của [Omarchy](https://omarchy.org/manual/the-top-bar/). Bên trái chọn phương pháp, giữa thanh là ô tìm kiếm, bên phải điều khiển lời giải và cửa sổ. Trên màn hình rộng từ 1.000 px, dãy số dọc cạnh phải cho phép chuyển bước. Việc thu gọn công cụ theo ngữ cảnh lấy cảm hứng từ [Ryoku](https://ryoku.dev/), [Ryoku 2](https://github.com/Ryoku-dev/ryoku/releases/tag/v2.0.0) và [Caelestia Shell](https://github.com/caelestia-dots/shell).

Giao diện dùng bảng màu Yue Eclipse trên nền đen. Các ký hiệu Hy Lạp và chỉ số đi kèm dùng MathML với STIX Two Math. Monaspace Neon dùng cho tiêu đề bước, điều hướng và số liệu. Nội dung dài dùng Geist. Các thành phần Motion Primitives trong `web/src/components/motion-primitives/` chuyển tên phương pháp, đánh dấu tab và đưa từng bước vào vùng đọc. Có thể giảm chuyển động qua cài đặt hệ điều hành.

C++ trả đủ lời giải trong một lần để hỗ trợ sao chép ngay. Với bảng trên 1.536 ô và hơn 12 hàng, React dựng 12 hàng đầu rồi chia phần còn lại theo khung hình, ưu tiên bước đang xem.

## Build trên Linux

Cần CMake 3.31 trở lên, Ninja, trình biên dịch C++23 có `std::format`, Eigen 3.4+, nlohmann_json 3.11+, Node.js 22.13+ LTS hoặc 24+ và npm. Bản desktop cần pkg-config và các gói phát triển GTK 4.12+, libadwaita-1, json-glib-1.0 và webkitgtk-6.0. Lần cài đầu cần mạng cho npm, Saucer v8.0.5 và các phụ thuộc CMake.

### Dùng mise

```sh
mise run setup    # Kiểm tra môi trường và cài phụ thuộc npm
mise run run      # Build và mở ứng dụng desktop
mise run dev      # Phát triển giao diện với Vite và CLI C++
```

Sau khi cài đặt, chọn `run` hoặc `dev` tùy cách làm việc. Các task dùng công cụ hệ thống và tự gọi `npm ci` khi cần. Chạy `mise tasks` để xem toàn bộ [task của PPS](mise.toml).

| Lệnh | Công dụng |
| --- | --- |
| `mise run configure` | Cấu hình Ninja Release và tạo liên kết `compile_commands.json` ở gốc dự án nếu chưa có |
| `mise run build` | Build `build/pps` và `build/pps-cli` |
| `mise run build:engine` | Build riêng thư viện C++ trong `build-engine/` |
| `mise run build:cli` | Build `build-cli/pps-cli` độc lập với Saucer và Node.js |
| `mise run build:web` | Kiểm tra kiểu và tạo `web/dist/` |
| `mise run typecheck`, `mise run lint`, `mise run format:check` | Kiểm tra TypeScript, ESLint và Prettier |
| `mise run format` | Ghi lại mã frontend theo định dạng Prettier |
| `mise run test` | Chạy cả `test:cpp` và `test:web` với bản build CLI |
| `mise run test:smoke` | Kiểm tra cửa sổ Saucer trong phiên đồ họa |

`dev` và `test:web` dùng `build-cli/pps-cli` trừ khi đã đặt `PPS_CLI`. Đặt `CMAKE_BUILD_PARALLEL_LEVEL` để thay đổi số luồng build mặc định là 3.

### Kiểm tra môi trường

Chạy `mise run check` để kiểm tra toàn bộ môi trường GCC trên Linux. Các task kiểm tra không cài gói. CMake cấu hình thử trong thư mục tạm, giữ nguyên `build/` hiện tại.

| Lệnh | Phạm vi kiểm tra |
| --- | --- |
| `mise run check:toolchain` | GCC, G++, C++23, Ninja, CMake, Eigen và nlohmann_json |
| `mise run check:gcc` | Biên dịch và liên kết chương trình nhỏ dùng `std::format` |
| `mise run check:ninja` | Ninja trong `PATH` và phiên bản |
| `mise run check:cmake` | Phiên bản tối thiểu của CMake |
| `mise run check:desktop` | Thư viện Linux của Saucer qua pkg-config |
| `mise run check:web` | Phiên bản Node.js và npm |

### Dùng CMake và npm trực tiếp

```sh
npm ci --prefix web
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j 3
./build/pps
```

CMake chạy `npm run build` trong `web/`, kiểm tra kiểu bằng `tsc --noEmit` trước khi chạy Vite và nhúng tài nguyên vào tệp thực thi. Bản desktop gọi C++ qua Saucer, không chạy máy chủ. Khi phát triển giao diện, chạy `npm run dev --prefix web` sau khi build CLI. Vite gọi `build/pps-cli` hoặc đường dẫn trong biến môi trường `PPS_CLI`.

## Frontend TypeScript

[tsconfig.json](web/tsconfig.json) bật `strict` và `noUncheckedIndexedAccess`. [model.ts](web/src/model.ts) quản lý dữ liệu đang nhập. [contracts.ts](web/src/contracts.ts) định nghĩa schema Zod và suy ra kiểu TypeScript của yêu cầu và lời giải. Trường `op` xác định dữ liệu bắt buộc của mỗi phép tính. [bridge.ts](web/src/bridge.ts) kiểm tra phản hồi cho cả Saucer và Vite.

```sh
npm run typecheck --prefix web
npm run lint --prefix web
npm run format:check --prefix web
```

Chạy `npm run format --prefix web` để định dạng mã nguồn TypeScript bằng Prettier. Dev server Vite chuyển đổi TSX khi phát triển. Dùng `npm run typecheck --prefix web -- --watch` khi muốn theo dõi lỗi kiểu liên tục.

## Kiểm tra

```sh
ctest --test-dir build --output-on-failure
npm test --prefix web
timeout 20 ./build/pps --smoke-test
```

Khi Vite đang chạy, dùng `node --experimental-strip-types web/tests/shell.mjs` từ thư mục gốc để kiểm tra 27 phương pháp và thao tác thu gọn bằng Chromium. Cần Playwright cùng Chromium. Có thể đặt `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH` và `PPS_WEB_URL` nếu dùng đường dẫn riêng.

Lệnh smoke test cần phiên đồ họa và kiểm tra nút cửa sổ, ẩn và hiện nhập liệu, lưới, bảng lời giải và giá trị Newton mẫu, sau đó kiểm tra chỉ số dưới của nhánh spline được chọn. Có thể build riêng lõi và CLI bằng `cmake -S . -B build-cli -DPPS_DESKTOP=OFF` rồi `cmake --build build-cli`.

## Backend C++

Xem [kiến trúc, sơ đồ luồng dữ liệu và hướng dẫn thêm thuật toán](docs/backend.md). Thư viện `pps_engine` cung cấp [`pps::execute(Command)`](core/application/solve.hpp) với dữ liệu C++ thuần. Cấu hình `-DPPS_ENGINE_ONLY=ON` để biên dịch riêng thư viện và kiểm thử mà không cần JSON, Saucer hay Node.js.

## Cấu trúc lời giải

[pps::solve](core/solver.hpp) nhận JSON. CLI nhận mỗi dòng một yêu cầu và trả về `result` hoặc `error`.

```sh
echo '{"op":"newton_forward","nodes":[0,2,5],"values":[1,5,26],"x":3}' | ./build/pps-cli
```

Đọc `result.steps` theo đúng thứ tự. Mỗi bước có `title`, `text` và tùy chọn `table` là chỉ số bắt đầu từ 0 trong `result.tables`. Ô trống ở bảng tam giác được biểu diễn bằng null. Mỗi bảng có `highlights` là danh sách cặp chỉ số [hàng, cột] tính từ 0, bỏ qua tiêu đề, và `highlightLabel` giải thích các ô được đánh dấu. Các hệ số đa thức trong `result.coefficients` theo bậc tăng dần. Bảng hồi quy tuyến tính và bậc hai hiển thị theo thứ tự PPS gốc.

Xem [danh mục phương pháp và hướng dẫn tải tài liệu ngoại tuyến](docs/algo/README.md) hoặc mở trực tiếp [bản PDF của FaMI](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/outputs/main.pdf).

## Giấy phép

Nhóm PPS phát hành mã nguồn của mình theo [giấy phép MIT](LICENSE). Các [thư viện, thành phần giao diện và phông chữ](docs/licenses/README.md) giữ giấy phép riêng. Giấy phép MIT của PPS không áp dụng cho tài liệu trong submodule FaMI.
