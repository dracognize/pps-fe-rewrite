# Kiến trúc backend PPS

PPS có hai điểm vào. Ứng dụng C++ gọi [`pps::execute(Command)`](../core/application/solve.hpp) để lấy `Result`. CLI và Saucer đi qua [`pps::dispatch`](../app/bridge.cpp) để trao đổi chuỗi JSON với cùng bộ tính.

```mermaid
flowchart LR
    CLI[CLI] --> Bridge
    Web[WebView Saucer] --> Bridge
    Bridge["dispatch"] --> API["solve · JSON"]
    API --> Decode["Registry · op → Command"]
    Decode --> Execute["execute · std::visit"]
    Native["Ứng dụng C++"] --> Execute
    Execute --> Math["Thuật toán"]
    Math --> Check["Kiểm tra Result"]
    Check --> Native
    Check --> Encode["Mã hóa JSON"]
    Encode --> Bridge
```

## Chọn điểm vào

| Target CMake | Header | Dữ liệu nhận và trả |
| --- | --- | --- |
| `pps_engine` | `application/solve.hpp` | `Command` → `Result` |
| `pps_core` | `solver.hpp` | Đối tượng JSON đầu vào → đối tượng JSON lời giải |
| `pps_bridge` | `bridge.hpp` | Chuỗi JSON → chuỗi chứa `result` hoặc `error` |

Ví dụ tính Newton tiến bằng C++23 với ba mốc trên đường cong y = 1 + x².

```cpp
#include <application/solve.hpp>
#include <iostream>

int main() {
    const auto result = pps::execute(pps::Interpolate{
        .method = pps::Interpolation::newton_forward,
        .data = {{0, 2, 5}, {1, 5, 26}},
        .query = 3.0,
    });
    for (const auto &step : result.steps)
        std::cout << step.title << '\n' << step.text << '\n';
    std::cout << result.value.value() << '\n'; // 10
}
```

Trong CMake, liên kết chương trình với `target_link_libraries(my_app PRIVATE pps_engine)`. Chế độ sau chỉ cần CMake, trình biên dịch C++23 và Eigen.

```sh
cmake -S . -B build-engine -DPPS_ENGINE_ONLY=ON
cmake --build build-engine -j 3
ctest --test-dir build-engine --output-on-failure
```

## Phân công trách nhiệm

1. **Adapter và Facade**. [`solver.cpp`](../core/adapters/json/solver.cpp) giữ chữ ký `pps::solve(json)`. [`decode.cpp`](../core/adapters/json/decode.cpp) kiểm tra kiểu trường và kích thước trước khi cấp phát. Bảng `operations` ánh xạ mỗi tên `op` tới một hàm tạo lệnh. Trình biên dịch kiểm tra trùng tên và thiếu hàm tạo.
2. **Command và Visitor**. [`command.hpp`](../core/application/command.hpp) định nghĩa 10 kiểu lệnh cho 27 phép tính. [`solve.cpp`](../core/application/solve.cpp) dùng `std::visit` chọn đúng hàm xử lý. Khi thêm một kiểu vào `Command`, phải cung cấp hàm xử lý tương ứng để biên dịch. Cả hai điểm vào đều kiểm tra lưới, kích thước và điều kiện biên trước khi chạy.
3. **Thuật toán**. [`solvers.hpp`](../core/algorithms/solvers.hpp) là giao diện nội bộ cho các hàm tính. Mỗi nhóm sinh cả kết quả lẫn lời giải. Spline và bình phương tối thiểu dùng chung [bộ giải QR](../core/algorithms/linear_system.cpp). Các kiểu Eigen chỉ xuất hiện trong phần triển khai thuật toán.
4. **Dữ liệu miền**. [`model.hpp`](../core/domain/model.hpp) định nghĩa `Samples`, `Table`, `Step` và `Result`. [`validate_result`](../core/domain/validation.cpp) kiểm tra số hữu hạn, liên kết bước với bảng và vị trí ô đánh dấu trước khi trả về.
5. **Xuất lời giải**. [`encode.cpp`](../core/adapters/json/encode.cpp) chuyển `StepKind` sang tên mà React sử dụng và điền `null` vào ô khuyết của bảng tam giác. Bản C++ giữ các hàng ngắn. Hai API thư viện báo lỗi bằng ngoại lệ. Bridge giới hạn 64 KiB, kiểm tra độ sâu JSON và chuyển ngoại lệ sang trường `error`.

## Tìm mã theo bài toán

| Lệnh | Phép tính | Mã nguồn |
| --- | --- | --- |
| `Interpolate` | Newton, Lagrange, Gauss, Bessel, Stirling | [interpolation.cpp](../core/algorithms/interpolation.cpp) |
| `SelectPoints`, `Ranges`, `Inverse`, `Chebyshev` | Chọn mốc, khoảng, nội suy ngược, lặp điểm bất động và Chebyshev | [intervals.cpp](../core/algorithms/intervals.cpp) |
| `Spline` | Bậc một, hai, ba | [spline.cpp](../core/algorithms/spline.cpp) |
| `Fit` | Tuyến tính, bậc hai và hệ hàm tự chọn | [fitting.cpp](../core/algorithms/fitting.cpp), [expression.cpp](../core/algorithms/expression.cpp) |
| `Evaluate`, `Factor`, `NodePolynomial` | Horner, đạo hàm, nhân, chia, đa thức nút | [polynomial.cpp](../core/algorithms/polynomial.cpp) |

## Thêm phương pháp

Nếu dữ liệu cùng dạng với một lệnh có sẵn, dùng lại lệnh đó. Ví dụ `fit_linear` và `fit_quadratic` cùng tạo `Fit` với hai bộ hàm cơ sở khác nhau. Chỉ thêm kiểu lệnh khi cách biểu diễn dữ liệu thay đổi.

- Định nghĩa thuật toán và thứ tự các bước. Với bảng tam giác, chỉ đánh dấu ô có giá trị thật. Chỉ số hàng và cột bắt đầu từ 0.
- Đăng ký tên `op` trong `operations`. Khi đưa phép tính lên WebView, cập nhật [schema yêu cầu và điều kiện kiểm tra phản hồi](../web/src/contracts.ts) cùng [danh mục giao diện](../web/src/model.ts). TypeScript suy ra kiểu từ schema này. Bảng đăng ký C++ và schema Zod được duy trì riêng.
- Thêm ví dụ gọi trực tiếp trong [commands.cpp](../tests/commands.cpp) và ca tích hợp tương ứng trong [regression.cpp](../tests/regression.cpp). Kiểm tra các bước trung gian cùng kết quả cuối.
