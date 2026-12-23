# Task BE-01 - An: lớp, bài tập, quản trị và tích hợp

**Người phụ trách:** Lê Văn An (`LeVanAnUITK19`). **Phối hợp:** Dân (bàn giao module và migration), Quang Anh (admin/giảng viên FE), Hải (sinh viên FE).

## Điểm xuất phát và bàn giao

Bạn đã xây CI, sửa lỗi tích hợp và viết hướng dẫn repo. Dân là tác giả ban đầu của `backend/src/class`, `subject`, `assignment` và một phần `admin`; trước khi sửa sâu, hai người cùng đọc service/repository/schema, ghi lại trường dữ liệu và hành vi API hiện tại. Sau bàn giao, bạn là người sửa chính bốn module này; Dân tập trung question/exam để tránh cùng sửa file.

Phạm vi ban đầu gồm các route lớp, môn học và bài tập, cùng danh sách tài khoản và đổi trạng thái tài khoản. Các API bổ sung, quyền truy cập và ví dụ JSON nằm trong [hợp đồng API BE-01](an-backend-api.md). Kiểm thử tích hợp sử dụng [bộ test nghiệp vụ PostgreSQL](business-tests.md).

## Phạm vi và thứ tự thực hiện

### P0 - Chốt API và dữ liệu dùng chung

1. Cùng Quang Anh/Hải lập contract cho class, subject, assignment, admin: endpoint hiện có, payload, response, phân trang/lọc, quyền và lỗi. Giữ prefix `/api/v1`; bổ sung API thiếu bằng PR riêng.
2. Kiểm tra migration so với code repository: khóa ngoại, tên cột, trạng thái, soft delete, file đính kèm. Tạo migration mới nếu phải đổi schema; không sửa `V1__init_schema.sql` sau khi đã được dùng để migrate.
3. Chuẩn bị dữ liệu test ba vai trò và các lớp thuộc/không thuộc giảng viên để thử quyền; không đưa tài khoản/mật khẩu thật vào repo.

### P0 - Lớp, môn và thành viên

1. SUBJECT: tạo/sửa/tìm/lọc/vô hiệu hóa; bảo toàn lớp và kết quả lịch sử. Chỉ ADMIN được ghi; quyền xem phù hợp với SRS và màn hình thật.
2. CLASS: tạo/sửa lớp, phân giảng viên, mã tham gia; chỉ TEACHER phụ trách hoặc ADMIN được sửa/xem thành viên theo chính sách. Sinh viên chỉ xem lớp mình tham gia và chỉ join lớp ACTIVE bằng mã hợp lệ; join lặp không tạo bản ghi trùng.
3. Rời/xóa sinh viên khỏi lớp phải giữ dữ liệu bài nộp/kết quả đã phát sinh và ngăn truy cập học tập về sau theo trạng thái thành viên.

### P0 - Bài tập và chấm bài

1. Giảng viên đúng lớp tạo/sửa/vô hiệu hóa bài tập; kiểm tra thời điểm bắt đầu, deadline, điểm tối đa, nộp muộn/nộp lại và file theo cấu hình. Không cho giảng viên khác thao tác bằng cách gọi API trực tiếp.
2. Sinh viên thuộc lớp xem/nộp bài; BE xác định đúng NOT_SUBMITTED, SUBMITTED, LATE, GRADED. Nộp lại chỉ khi được phép, trước deadline theo quy tắc đã thống nhất; request lặp không tạo hai bài nộp hiện hành.
3. Chấm điểm trong `[0, maxScore]`, lưu nhận xét và thời điểm chấm/cập nhật. Bảo toàn bài đã nộp khi vô hiệu hóa bài tập hoặc thay đổi lớp.
4. Upload thật qua cấu hình được cho phép; nếu Cloudinary/email chưa cấu hình, báo rõ ở môi trường test, không trả URL mock như file tải được.

### P0 - Quản trị và kiểm thử tích hợp

1. Bổ sung API admin cần thiết để Quang Anh thay dữ liệu mẫu: tạo/cập nhật người dùng và hồ sơ student/teacher, khóa/mở khóa; các API môn/lớp dùng lại module hiện có khi đủ. Giữ role/mã định danh không cho người dùng tự sửa; không trả `passwordHash`.
2. Cung cấp số liệu dashboard admin thật hoặc document endpoint chưa có. Tạo endpoint log chỉ khi đã có cơ chế ghi log đáng tin; không trả log mẫu.
3. Viết kiểm thử hoặc bộ request có thể chạy lại với DB cho join lớp, nộp/nộp lại/chấm bài, quyền sai vai trò/sai lớp, khóa tài khoản và dữ liệu sau refresh. Bổ sung job CI thích hợp khi test đã ổn định; không xóa gate hiện có.

### P1 - Sau luồng cốt lõi

Audit log cho hành động quan trọng, thống kê bài tập, tài liệu OpenAPI và backup/restore theo SRS. Ưu tiên theo thời gian còn lại và ghi rõ phần chưa đạt.

## Ranh giới phối hợp

- Dân sở hữu `question`, `exam`, `attempt/result` logic. Nếu cần sửa class membership hoặc schema dùng chung cho thi, thống nhất interface và review chéo trước khi merge.
- Quang Anh/Hải là người quyết định UX; bạn cung cấp lỗi nghiệp vụ và response nhất quán. Không giải quyết thiếu API bằng dữ liệu mock FE.
- PR về migration, quyền và xóa dữ liệu cần Dân review. Bạn review PR BE exam của Dân, nhất là idempotency và truy cập dữ liệu người khác.

## Hợp đồng API bàn giao cho FE

[Hợp đồng API BE-01](an-backend-api.md) là tài liệu tham chiếu cho Quang Anh và Hải khi nối các luồng quản trị, lớp, môn, bài tập và thông báo. Khi contract thay đổi, cập nhật ví dụ và kiểm thử trong cùng PR.

## Tiêu chí nghiệm thu

- [x] Có contract API cho hai FE và ví dụ request/response.
- [ ] ADMIN dùng FE của Quang Anh quản lý user/subject/class trên PostgreSQL; dữ liệu giống nhau ở hai trình duyệt; user bị khóa không đăng nhập được.
- [ ] STUDENT chỉ join lớp ACTIVE bằng mã hợp lệ; join lặp, mã sai, lớp đóng được xử lý đúng; dữ liệu học tập không mất khi rời/bị xóa khỏi lớp.
- [ ] TEACHER đúng lớp tạo/giao/chấm bài; TEACHER khác và STUDENT không thể gọi API quản lý bài của lớp đó.
- [ ] STUDENT đúng lớp nộp nội dung/file theo hạn; nộp muộn/nộp lại/request lặp tuân theo cấu hình; chỉ một bài nộp hiện hành.
- [ ] Điểm không vượt max, nhận xét và thời gian cập nhật tồn tại sau reload; vô hiệu hóa không xóa lịch sử cần bảo toàn.
- [ ] Kiểm thử DB/API nêu trên có kết quả lặp lại được; CI BE liên quan pass; PR nêu dữ liệu seed, lệnh chạy và giới hạn chưa kiểm tra.
- [ ] Contract FE-BE trong task Quang Anh/Hải và task này dùng cùng tên trường, envelope, quyền, mã lỗi; endpoint bổ sung được đánh dấu đã triển khai sau khi có test DB.

## Prompt AI gợi ý

```text
Bạn đang làm BE Node/Express/PostgreSQL cho Azota. Hãy đọc docs/README.md,
docs/task-an-be.md, backend/src/app.js, module class/subject/assignment/admin,
migration, middleware auth và route liên quan trước khi sửa. Dân đã viết module gốc;
giữ tương thích API hiện có trừ khi contract FE-BE đã thống nhất thay đổi.
Lượt này chỉ làm [điền một lát cắt nhỏ, ví dụ: kiểm tra quyền giảng viên khi sửa lớp].
Đưa ra trường hợp lỗi, quyền đối tượng và tác động dữ liệu lịch sử trước khi code.
Nếu đổi DB, tạo migration mới. Kiểm thử bằng PostgreSQL với ADMIN, TEACHER đúng/sai
lớp, STUDENT đúng/sai lớp; kiểm tra request lặp. Báo file đổi, lệnh/kết quả test,
request/response mẫu và phần chưa xác minh. Không sửa module exam/question của Dân.
```

## PR nhỏ đề xuất

`feature/class-subject-access` → `feature/assignment-submission-grading` → `feature/admin-user-api` → `ci/backend-integration-tests`. Chia thêm nếu PR vượt quá một luồng có thể review trong một lần.
