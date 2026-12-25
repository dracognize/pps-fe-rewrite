# Giấy phép của các thành phần bên thứ ba

Mã, phông chữ và tài liệu từ dự án khác giữ giấy phép riêng. Khi phân phối bản desktop, hãy kèm thông báo bản quyền và giấy phép của những thành phần được đóng gói, kể cả tài nguyên web nhúng trong tệp thực thi.

## Giao diện

| Thành phần | Giấy phép và lưu ý |
| --- | --- |
| [shadcn/ui](shadcn-ui.txt), [Motion Primitives](motion-primitives.txt) | MIT. Giữ thông báo bản quyền và nội dung giấy phép cùng các thành phần đã chỉnh sửa. |
| [Monaspace Neon](monaspace.txt), [Geist](geist.txt), [STIX Two Math](stix-two-math.txt) | SIL OFL 1.1. Giữ giấy phép và thông báo bản quyền khi nhúng hoặc phân phối lại font. |
| React, Radix UI, Motion, cmdk, Zod, clsx, tailwind-merge | MIT. Giữ thông báo của từng gói được phân phối. |
| Lucide React | [ISC và MIT](https://github.com/lucide-icons/lucide/blob/main/LICENSE) cho các nhóm biểu tượng tương ứng. Giữ cả hai thông báo. |
| class-variance-authority | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). Kèm giấy phép, giữ thông báo liên quan và ghi rõ thay đổi nếu sửa mã thư viện. |
| tslib | [0BSD](https://spdx.org/licenses/0BSD.html). |

[package-lock.json](../../web/package-lock.json) ghi phiên bản và giấy phép khai báo của các gói npm. Khi phát hành, lấy nội dung giấy phép và tệp `NOTICE` nếu có từ đúng phiên bản đã cài.

## Ứng dụng C++

- [Saucer 8.0.5](https://github.com/saucer/saucer/blob/v8.0.5/LICENSE) và [nlohmann/json](https://github.com/nlohmann/json/blob/develop/LICENSE.MIT) dùng MIT. Giữ thông báo của các thư viện được liên kết vào bản phát hành.
- [Eigen](https://libeigen.gitlab.io/) chủ yếu dùng MPL 2.0. Khi phân phối mã máy chứa Eigen, chỉ dẫn cách lấy mã nguồn Eigen tương ứng, kể cả thay đổi của nhóm nếu có. Xem [hướng dẫn của Mozilla](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) và các tệp `COPYING.*` của phiên bản sử dụng.
- Bản Linux liên kết với GTK4 và [WebKitGTK](https://webkit.org/licensing-webkit/) của hệ thống. Nếu đóng gói lại các thư viện này, kiểm tra điều khoản LGPL, BSD và các giấy phép đi kèm từng phiên bản.

## Tài liệu tham khảo

[FaMI-gts-pps](https://github.com/Hieeus9306/FaMI-gts-pps/tree/87c3352d0820d59b7bc500c6dcdae834b6792d08) là [Git submodule tùy chọn](../algo/README.md). Giấy phép của PPS không cấp quyền riêng cho PDF và mã LaTeX ở kho đó.
