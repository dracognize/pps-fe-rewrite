# Xấp xỉ hàm số trong PPS

[Bản PDF](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/outputs/main.pdf) và [mã LaTeX](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/main.tex) lấy từ [Hieeus9306/FaMI-gts-pps, bản 87c3352](https://github.com/Hieeus9306/FaMI-gts-pps/tree/87c3352d0820d59b7bc500c6dcdae834b6792d08). Các liên kết dưới đây mở trực tiếp bản gốc. Bạn có thể build và chạy PPS mà không cần tải tài liệu.

Nếu cần đọc ngoại tuyến, chạy lệnh sau từ thư mục gốc của PPS.

```sh
git submodule update --init --depth 1 -- docs/algo/FaMI-gts-pps
```

Mở `docs/algo/FaMI-gts-pps/outputs/main.pdf`. Submodule dùng nguyên cây thư mục của FaMI, bao gồm cả các tệp `.bak*` mà dự án gốc theo dõi. PPS chỉ lưu mã commit tham chiếu.

Phạm vi tính toán bám theo [pps, bản e518cd2](https://github.com/dracognize/pps/tree/e518cd27cdbf69d5442d87dedb5d69d1878e0aab) và giao diện dòng lệnh `pps-front-end`. Thư mục `chapter1` của PPS tương ứng với [Chương VI](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/Overview_VI.tex) của FaMI. Hai phép `select` và `inverse_iteration` có trong thư viện PPS cũ nhưng chưa xuất hiện trong danh sách 25 phép tính của giao diện cũ. Các chương khác và spline bậc bốn, bậc năm chỉ có trong tài liệu.

## Chọn phương pháp

Nhập các cặp `(xᵢ, yᵢ)` theo thứ tự hoành độ tăng dần. Trong yêu cầu gửi [bộ tính C++](../../core/solver.hpp), `nodes` chứa các hoành độ và `values` chứa các tung độ theo đúng thứ tự đó. Dùng `x` khi cần tính giá trị hàm, `target` khi đã có tung độ và cần tìm hoành độ.

| Bài toán | Phép tính trong trường `op` | Khi nào dùng |
| --- | --- | --- |
| [Lagrange](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.1.Lagrange.tex) | `lagrange` | Mốc bất kỳ. Từng đa thức cơ sở bằng 1 ở mốc của nó và bằng 0 ở các mốc còn lại. |
| [Newton](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.2.Newton.tex) | `newton_forward`, `newton_backward` | Tính tỷ sai phân từ đầu hoặc cuối bảng. |
| [Newton cách đều](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.2.Newton.tex) | `newton_equal_forward`, `newton_equal_backward` | Dùng sai phân hữu hạn khi bước lưới cố định. |
| [Gauss I, II](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.3.Gauss.tex) và [Stirling](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.4.Stirling.tex) | `gauss1`, `gauss2`, `stirling` | Số mốc lẻ, cách đều, có một mốc chính giữa. |
| [Bessel](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/4.Polynomials/4.5.Bessel.tex) | `bessel` | Số mốc chẵn, cách đều. Tâm nằm giữa hai mốc giữa. |
| [Chọn mốc](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/3.ExtractPoint/3.tex) | `select`, `select_equal` | Lấy `count` mốc liên tiếp quanh `x`. Dùng biến thể thứ hai cho lưới đều. |
| [Khoảng đơn điệu và khoảng cách ly](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/5.Inverse/5.1.Intervals.tex) | `monotonic`, `isolating` | Tách các nhánh tăng, giảm. Phép thứ hai giữ các nhánh bao lấy `target`. |
| [Hàm ngược](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/5.Inverse/5.2.InverseFunction.tex) | `inverse` | Đổi vai trò của x và y trên từng nhánh. Chọn `method` là `forward`, `backward` hoặc `lagrange`. |
| [Lặp điểm bất động](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/5.Inverse/5.3.FixedPoint.tex) | `inverse_iteration` | Lưới đều, `tolerance` dương. Cả hai phép ngược dùng tối đa `count` mốc cho mỗi phép nội suy. |
| [Mốc Chebyshev](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/1.OptimalPoints/1.tex) | `chebyshev` | Sinh `count` nghiệm Chebyshev trên khoảng từ `lower` đến `upper`. Không cần bảng dữ liệu. |
| Spline [bậc một](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/II.Spline/1.Linear.tex), [bậc hai](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/II.Spline/2.Quadratic.tex), [bậc ba](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/II.Spline/3.Cubic.tex) | `spline_linear`, `spline_quadratic`, `spline_cubic` | Ghép đa thức trên từng khoảng. Bậc hai nối liên tục đến đạo hàm thứ nhất, bậc ba đến đạo hàm thứ hai. |
| Bình phương tối thiểu [tuyến tính](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/III.LSP/1.LinearLSP.tex), [bậc hai](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/III.LSP/2.QuadraticLSP.tex), [tổng quát](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/III.LSP/3.GeneralLSP.tex) | `fit_linear`, `fit_quadratic`, `fit` | Dữ liệu có nhiễu. Chọn hàm cơ sở trong `basis` cho mô hình tổng quát. |
| Horner [tính giá trị](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/2.HornerTable/2.2.Value.tex), [đạo hàm](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/2.HornerTable/2.4.Derivative.tex) | `evaluate`, `derivative` | Nhập hệ số `a` và `x`. Với đạo hàm, thêm cấp `order`. |
| Horner [chia](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/2.HornerTable/2.3.DividePoly.tex), [nhân](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/2.HornerTable/2.5.MultiplyPoly.tex) | `divide`, `multiply` | Nhập `a` và nhân tử bậc nhất `b = [b₀,b₁]` với b₁ khác 0. |
| [Đa thức nút](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/I.Interpolation/2.HornerTable/2.6.OmegaCofficients.tex) | `node_polynomial` | Chỉ cần `nodes` và `power`. Với `power = k`, mỗi mốc xᵢ đóng góp một thừa số (xᵏ − xᵢ). |

## Đối chiếu kết quả bằng tay

Các ví dụ dưới đây là đối tượng JSON đầu vào của `pps::solve`. Giữ nguyên dấu chấm thập phân trong JSON.

### Nội suy với bước lưới khác 1

```json
{"op":"stirling","nodes":[2,4,6],"values":[5,17,37],"x":5}
```

Ba điểm nằm trên P(x) = 1 + x². Do đó `value` bằng 26 và `coefficients` bằng `[1,0,1]`. Hệ số x⁰ đứng trước, tiếp đến x¹, x². Dùng cùng bộ dữ liệu cho Newton hoặc Lagrange để so sánh. Nếu tính bằng tay trong biến t = (x − 4)/2, ta được Q(t) = 17 + 16t + 4t². Hai cách viết đều cho 26 tại x = 5.

### Nội suy ngược

```json
{"op":"inverse_iteration","nodes":[10,12,14],"values":[3,7,11],"target":5,"count":3,"tolerance":1e-8}
```

Trên đoạn đầu, P(t) = 3 + 4t, nên t = 0,5. Khi đổi về x, dùng hoành độ mốc gốc cộng với th, tức x = 10 + 0,5 × 2 = 11. Ở bước cuối của mục 5.3 trong tài liệu, P(0) là **tung độ** nên không thể dùng làm hoành độ mốc gốc.

### Spline bậc ba tự nhiên

Mỗi hàng của `boundary` giữ thứ tự hệ số của PPS cũ. Bốn số đầu lần lượt nhân với **S″(x₀), S′(xₙ), S′(x₀), S″(xₙ)**. Số thứ năm là vế phải γ. Khi chép từ công thức lý thuyết ở đầu mục spline bậc ba của FaMI, hãy đổi chỗ cột thứ hai và thứ tư.

```json
{"op":"spline_cubic","nodes":[0,1,2],"values":[0,1,0],"x":0.5,"boundary":[[1,0,0,0,0],[0,0,0,1,0]]}
```

Hai điều kiện biên đặt đạo hàm cấp hai ở hai đầu bằng 0. Đạo hàm cấp hai tại nút giữa là −3. Trên đoạn đầu S(x) = 1,5x − 0,5x³, do đó S(0,5) = 0,6875. Khi tự lập hệ, lấy độ dốc đoạn bên phải trừ độ dốc đoạn bên trái cho vế phải tại nút giữa.

Với spline bậc hai, điều kiện biên có dạng αS′(x₀) + βS′(xₙ) = γ. Theo tài liệu, có thể chọn α = 1 và β = (−1)ⁿ, với n là số **khoảng**. Ví dụ, ba mốc tương ứng hai khoảng nên chọn β = 1.

### Bình phương tối thiểu

```json
{"op":"fit","nodes":[0,1,2],"values":[1,2,5],"basis":["1","x"],"x":1.5}
```

Đường thẳng thu được là F(x) = 2/3 + 2x. Dãy `coefficients` giữ đúng thứ tự các hàm trong `basis`. Tại ba mốc, hiệu F(xᵢ) − yᵢ lần lượt là −1/3, 2/3, −1/3. Tổng bình phương các hiệu (SSE) là 2/3. Chia cho số điểm được MSE = 2/9, rồi lấy căn để có [RMSE](https://github.com/Hieeus9306/FaMI-gts-pps/blob/87c3352d0820d59b7bc500c6dcdae834b6792d08/Contents/Chapter%20VI/III.LSP/4.Evaluate.tex) ≈ 0,471405.

Các hàm cơ sở dùng biến `x`, hằng `pi`, `e`, phép `+ - * / ^`, ngoặc và các hàm `sin`, `cos`, `tan`, `exp`, `log`, `log10`, `sqrt`, `abs`. Viết phép nhân tường minh như `2*x`. Tránh các cột phụ thuộc tuyến tính như `["1","x","2*x"]` vì có nhiều bộ hệ số cho cùng một hàm.

### Chia cho đa thức có hệ số bậc nhất khác 1

```json
{"op":"divide","a":[1,3,2],"b":[-1,2]}
```

Kiểm tra bằng đẳng thức 1 + 3x + 2x² = (2x − 1)(x + 2) + 3. Thương có hệ số `[2,1]`, số dư `remainder` bằng 3.
