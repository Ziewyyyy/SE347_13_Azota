# Task BE-01 - An: lớp, bài tập, quản trị và tích hợp

**Người phụ trách:** Lê Văn An (`LeVanAnUITK19`). **Phối hợp:** Dân (bàn giao module và migration), Quang Anh (admin/giảng viên FE), Hải (sinh viên FE).

## Điểm xuất phát và bàn giao

Bạn đã xây CI, sửa lỗi tích hợp và viết hướng dẫn repo. Dân là tác giả ban đầu của `backend/src/class`, `subject`, `assignment` và một phần `admin`; trước khi sửa sâu, hai người cùng đọc service/repository/schema, ghi lại trường dữ liệu và hành vi API hiện tại. Sau bàn giao, bạn là người sửa chính bốn module này; Dân tập trung question/exam để tránh cùng sửa file.

Backend hiện có route class/join/leave/member, subject CRUD, assignment/submission/grade. `backend/src/admin/routes/admin.routes.js` mới có danh sách user và đổi trạng thái; chưa có đủ API để màn hình admin quản lý sinh viên, giảng viên, môn/lớp bằng dữ liệu thật. [CI kiểm thử nghiệp vụ với PostgreSQL](business-tests.md) đã có bộ khung; mỗi PR cần bổ sung ca kiểm thử cho phần nghiệp vụ mới.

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

## Hợp đồng API cần bàn giao cho FE

Prefix là `/api/v1`; các dòng **Có** là route hiện hữu, không đồng nghĩa đã qua kiểm thử DB. Quy ước auth/error/thời gian ở [kế hoạch chung](README.md#hợp-đồng-fe-be-cần-chốt-trước-khi-code). An là người chốt response cuối cùng với Quang Anh/Hải, cập nhật tài liệu này trong PR nếu thay đổi contract.

| Nghiệp vụ | Route hiện có và payload | Response hiện tại / việc cần chốt |
| --- | --- | --- |
| Subject | **Có:** `GET /subjects?search=&status=&teacherId=`, `GET /subjects/:subjectId`, `POST /subjects` `{subjectCode,subjectName,credits,description}`, `PUT /subjects/:subjectId`, `DELETE /subjects/:subjectId` | GET list `{success,total,data}`; create/update `{success,message,data}`. Chốt `DELETE` trả trạng thái INACTIVE và giữ liên kết lịch sử; chỉ ADMIN ghi. |
| Class | **Có:** `GET /classes?teacherId=&subjectId=&search=&status=`; `POST /classes` `{classCode,className,subjectId,teacherId,semester,academicYear}`; `GET/PUT /classes/:classId` | GET list `{success,totalClass,totalStudent,data}`; create/update `{success,message,data}`. **Cần sửa:** không dùng `teacherId` do client truyền để lọc lớp TEACHER; kiểm tra chủ lớp ở read/update. |
| Thành viên | **Có:** `POST /classes/join` `{inviteCode}`; `GET /classes/:classId/students`; `POST /classes/:classId/students` `{studentIds:string[]}`; `DELETE /classes/:classId/students/:studentId`; `POST /classes/:classId/leave` | Chốt lỗi mã sai/lớp đóng/đã tham gia, trạng thái LEFT/REMOVED, bảo toàn bài nộp/điểm; GET students chỉ ADMIN hoặc giảng viên phụ trách. |
| Assignment | **Có:** `GET/POST /classes/:classId/assignments`; `GET/PUT/DELETE /assignments/:id`. POST/PUT multipart field `file`, `title`, `description`, `startTime`, `deadline`, `maxScore`, `allowLate` | GET trả `{success,data}`; create/update trả `{success,message,data}`. **Cần sửa:** import `updateAssignmentSchema` trong controller trước khi dùng PUT; chốt `allowResubmission` vì DB có cột nhưng validator/request hiện chưa có; giữ dữ liệu lịch sử khi DELETE. |
| Nộp/chấm | **Có:** `POST /assignments/:id/submit` multipart `content`, `file`; `GET /assignments/:id/my-submission`; `GET /assignments/:id/submissions`; `POST /assignments/submissions/:submissionId/grade` `{score,feedback}` | Nộp/chấm trả `{success,message,data}`; my-submission trả `data:null` nếu chưa nộp; submissions trả `data:{assignmentId,assignmentTitle,maxScore,totalSubmissions,submissions}`. Chốt nộp lại, request lặp, file/URL và trạng thái NOT_SUBMITTED. |
| Admin | **Có:** `GET /admin/users?page=&limit=&search=&role=&status=` → `{success,page,limit,total,totalPages,users}`; `PATCH /admin/users/:userId/status` `{status:ACTIVE|LOCKED|DISABLED}` | **Cần bổ sung:** route tạo/sửa user và hồ sơ student/teacher để thay service localStorage. Trước khi code, An + Quang Anh chốt endpoint, payload, response, cách tạo mật khẩu/tài khoản, không trả `passwordHash`. Admin dashboard/audit log cũng chưa có API tương ứng. |

**Mẫu cần giao cho FE:** ít nhất một JSON thành công và một JSON lỗi cho join lớp, tạo bài tập, nộp và chấm; rõ `data` ở cấp nào. Ví dụ lỗi Zod: `{ "success": false, "message": "Dữ liệu không hợp lệ", "errors": [{ "field": "deadline", "message": "..." }] }`. Các mã `400/401/403/404/409` phải được kiểm thử và document theo từng route. Với upload, ghi rõ `Content-Type: multipart/form-data`, giới hạn file hiện 25 MB và hành vi khi storage chưa cấu hình.

## Tiêu chí nghiệm thu

- [ ] Có contract API cho hai FE và ví dụ request/response đã thử, ghi rõ endpoint mới so với endpoint hiện có.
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
