# Azota - Hệ thống quản lý bài tập và thi trực tuyến trong trường

Đồ án môn **Công nghệ Web và ứng dụng** của **nhóm 13**. Hệ thống hỗ trợ quản lý lớp học, giao và nộp bài tập, tổ chức bài kiểm tra, chấm điểm và theo dõi kết quả học tập. Ba vai trò chính là **sinh viên**, **giảng viên** và **quản trị viên**. Phạm vi chức năng được mô tả trong SRS v1.0 của nhóm; các chức năng trong tài liệu không mặc nhiên đã hoàn thành trong code.

## Thành viên

| Thành viên | MSSV |
| --- | --- |
| Trịnh Quang Anh | 24520132 |
| Trần Thanh Dân | 24520248 |
| Lê Văn An | 24520051 |
| Nguyễn Quốc Hải | Chưa cập nhật |

## Kế hoạch hoàn thành

Xem [kế hoạch nhóm và bốn task theo người phụ trách](docs/README.md). Mỗi task ghi phần việc tiếp nối code hiện có, thứ tự triển khai, tiêu chí nghiệm thu và prompt AI gợi ý. Các task là kế hoạch công việc, không phải danh sách chức năng đã hoàn thành.

## Công nghệ đang dùng

| Phần | Công nghệ |
| --- | --- |
| Frontend (`azota-frontend/`) | React, Vite, React Router, Axios, ESLint |
| Backend (`backend/`) | Node.js, Express, PostgreSQL (`pg`), JWT, Zod |
| Cơ sở dữ liệu và môi trường chạy | PostgreSQL 16, Flyway migrations, Docker và Docker Compose |
| Tích hợp | Nodemailer cho email OTP, Cloudinary cho ảnh và file |
| CI | GitHub Actions |

## Cấu trúc repo

```text
azota-frontend/  Giao diện React
backend/src/     API Express theo các module nghiệp vụ
backend/migrations/  SQL migrations chạy bằng Flyway
backend/docker-compose.yml  PostgreSQL, Flyway và backend cho môi trường phát triển
.github/workflows/ci.yml  Kiểm tra tự động khi mở PR vào main hoặc push lên main
```

## Chạy ở máy cá nhân

Yêu cầu **Node.js 22**, npm và Docker Compose nếu chạy toàn bộ backend cùng PostgreSQL.

1. Tạo `backend/.env` từ `backend/.env.example`; thay các giá trị `CHANGE_ME` bằng cấu hình riêng. Không commit `.env` hoặc thông tin bí mật.
2. Trong `backend/`, chạy `docker compose up --build`. Compose khởi động PostgreSQL, chạy Flyway migration rồi chạy API ở `http://localhost:5000`. Endpoint kiểm tra cơ bản là `http://localhost:5000/health`.
3. Tạo `azota-frontend/.env` từ `azota-frontend/.env.example`. Trong `azota-frontend/`, chạy `npm ci` rồi `npm run dev`. Biến `VITE_API_URL` mặc định trỏ tới `http://localhost:5000/api/v1`.

Email và Cloudinary cần cấu hình thật khi thử các luồng gửi email và tải file. Cấu hình Compose trong repo dành cho phát triển, chưa phải cấu hình triển khai production.

## Quy ước nhánh và làm việc nhóm

`main` là nhánh tích hợp. Mỗi đầu việc dùng một nhánh riêng, tạo từ `main` mới nhất. Đặt tên ngắn, chữ thường, dùng dấu `-` giữa các từ:

| Loại việc | Mẫu | Ví dụ |
| --- | --- | --- |
| Chức năng | `feature/<ten-chuc-nang>` | `feature/exam-results` |
| Sửa lỗi | `fix/<ten-loi>` | `fix/login-validation` |
| Tài liệu | `docs/<noi-dung>` | `docs/readme-guide` |
| CI và hạ tầng | `ci/<noi-dung>` hoặc `chore/<noi-dung>` | `ci/api-tests` |

Các nhánh cũ chưa theo mẫu vẫn có thể tiếp tục; dùng mẫu này cho đầu việc mới. Tránh commit trực tiếp lên `main`.

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/ten-chuc-nang
# sửa code, tự kiểm tra, commit và push
git push -u origin feature/ten-chuc-nang
```

### Tạo và merge Pull Request

1. Mở PR từ nhánh làm việc vào `main`. Tiêu đề nêu rõ việc làm, ví dụ `feat: add exam results API` hoặc `fix: validate login form`.
2. Trong mô tả PR, ghi **thay đổi gì**, **cách kiểm tra**, ảnh giao diện nếu có, và các giới hạn/chức năng chưa hoàn thành. Giữ PR tập trung vào một đầu việc để dễ review.
3. Trước khi xin review, tự chạy kiểm tra liên quan: frontend dùng `npm run lint` và `npm run build` trong `azota-frontend/`; backend kiểm tra cú pháp và thử các API bị ảnh hưởng. Khi có test tự động cho tính năng, chạy chúng và ghi kết quả vào PR.
4. Nếu `main` thay đổi làm PR bị conflict, cập nhật nhánh từ `main`, giải quyết conflict, kiểm tra lại rồi push. Không dùng cách chọn toàn bộ một phía khi hai bên đều có logic cần giữ.
5. Chỉ merge khi **các check CI liên quan đã pass**, conflict đã hết và người review đã xem thay đổi. Nếu CI đỏ, sửa nguyên nhân trong code hoặc cấu hình, rồi chờ CI chạy lại. Không tắt check chỉ để merge.

Workflow CI có job **Detect changed paths**; thay đổi BE chạy **Backend syntax** và **Backend business tests** với PostgreSQL 16, thay đổi FE chạy **Frontend lint and build**. Sửa workflow sẽ chạy cả hai phần. **Merge checks** luôn tổng hợp các check cần chạy; đây là tên check để cấu hình bắt buộc trước khi merge vào `main`. Xem [cách chạy test, phạm vi kiểm thử và cấu hình required check](docs/business-tests.md). CI xanh chưa thay thế nghiệm thu giao diện hoặc xác nhận mọi yêu cầu SRS đã hoàn thành; ruleset của `main` quyết định việc chặn nút Merge.
