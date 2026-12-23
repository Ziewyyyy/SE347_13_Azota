# Hợp đồng API BE-01

Các route dùng prefix `/api/v1` và header `Authorization: Bearer <accessToken>`. Thời gian dùng ISO 8601 kèm múi giờ. PostgreSQL trả các trường điểm kiểu decimal dưới dạng chuỗi JSON, ví dụ `"8.50"`.

## Quản trị tài khoản

| Route | Request | Response |
| --- | --- | --- |
| `GET /admin/users` | Query `page`, `limit`, `search`, `role`, `status`. Mặc định trang 1, 20 tài khoản mỗi trang, tối đa 100. | `{success,page,limit,total,totalPages,users}`. Mỗi hàng có `userId`, `role`, `status`, `fullName`, `email` và trường ID/mã sinh viên, giảng viên. |
| `POST /admin/users` | `email`, `fullName`, `role`, `password`. Hồ sơ STUDENT nhận thêm `code`, `faculty`, `major`. Hồ sơ TEACHER nhận thêm `code`, `faculty`, `department`. | `201`, `{success,data}` với hồ sơ đã lưu. |
| `GET /admin/users/:userId` | Lấy hồ sơ đầy đủ để điền form. | `{success,data}` với `studentId`, `studentCode`, `studentFaculty`, `major`, `teacherId`, `teacherCode`, `teacherFaculty`, `department` theo vai trò. Trường của vai trò khác có giá trị `null`. |
| `PATCH /admin/users/:userId` | Gửi trường cần sửa như `email`, `fullName` và dữ liệu hồ sơ theo vai trò. Gửi `null` để xóa giá trị trường hồ sơ tùy chọn. | `{success,data}` với hồ sơ đã cập nhật. `role` và ID giữ nguyên. |
| `PATCH /admin/users/:userId/status` | `{"status":"ACTIVE"}`, `LOCKED` hoặc `DISABLED`. | `{success,data}` với hồ sơ hiện tại. Khóa hoặc vô hiệu hóa thu hồi phiên cũ. Khi mở lại, người dùng cần đăng nhập lại. |
| `GET /admin/dashboard` | Không có body. | `{success,data:{totalStudents,totalTeachers,totalClasses,totalSubjects,totalExams}}`. Đếm tổng hồ sơ theo vai trò và tổng lớp/môn, gồm cả trạng thái không hoạt động. Đề ARCHIVED được loại khỏi tổng. |
| `GET /admin/audit-logs` | Query `page`, `limit` giống danh sách tài khoản. | `{success,page,limit,data}`. Mỗi hàng chứa `auditLogId`, `actorId`, `actorName`, `action`, `entityType`, `entityId`, `createdAt`. Log ghi khi tạo, sửa hoặc đổi trạng thái tài khoản. |

Mọi route trên yêu cầu ADMIN. Response tài khoản chỉ chứa thông tin hồ sơ dành cho FE. Email hoặc mã hồ sơ trùng trả `409`. Tài khoản không tồn tại trả `404`. Tự khóa hoặc tự vô hiệu hóa trả `409`.

Ví dụ tạo hồ sơ TEACHER

```json
{
  "email": "teacher@example.test",
  "fullName": "Nguyễn Văn A",
  "role": "TEACHER",
  "password": "example-only-password",
  "code": "GV001",
  "faculty": "CNTT",
  "department": "Kỹ thuật phần mềm"
}
```

`POST /auth/login` trả `data.user.teacherId` hoặc `data.user.studentId`. `GET /auth/me` trả các ID tương ứng trong `data`. Form tạo lớp của giảng viên dùng `teacherId` của tài khoản đăng nhập ngay cả khi giảng viên chưa có lớp.

## Môn, lớp và thành viên

| Route | Hành vi |
| --- | --- |
| `GET /subjects?search=&status=&teacherId=`, `GET /subjects/:subjectId` | Danh sách `{success,total,data}`; chi tiết `{success,data}`. Danh sách cho TEACHER và STUDENT mặc định lấy môn ACTIVE. |
| `POST /subjects`, `PUT /subjects/:subjectId`, `DELETE /subjects/:subjectId` | ADMIN ghi. Khi tạo gửi `subjectCode`, `subjectName`, `credits` và `description` (hai trường cuối tùy chọn). Khi xóa, API trả `{success,message,data:{message,status:"INACTIVE",deactivated:true}}` và giữ liên kết lịch sử. |
| `GET /classes?teacherId=&subjectId=&search=&status=`, `GET /classes/:classId` | Danh sách `{success,totalClass,totalStudent,data}`. TEACHER chỉ thấy lớp được phân công; STUDENT chỉ thấy lớp mà mình là thành viên ACTIVE. |
| `POST /classes`, `PUT /classes/:classId` | Tạo với `classCode`, `className`, `subjectId`, `teacherId`, `semester` và `academicYear` (hai trường cuối tùy chọn). TEACHER quản lý lớp của mình. ADMIN có thể đổi phân công. Môn và giảng viên phải đang hoạt động khi tạo lớp. |
| `POST /classes/join` | STUDENT gửi `{"inviteCode":"AZ7C103B9F"}`. Mã sai trả `404`, lớp đóng hoặc đã tham gia hoặc bị xóa khỏi lớp trả `409`. |
| `GET /classes/:classId/students`, `POST /classes/:classId/students`, `DELETE /classes/:classId/students/:studentId` | ADMIN hoặc giảng viên phụ trách. Thêm bằng `{studentIds:[...]}` với ID hồ sơ hoặc mã sinh viên, tối đa 200 phần tử. Xóa chuyển thành viên sang REMOVED. |
| `POST /classes/:classId/leave` | STUDENT chuyển thành viên sang LEFT. Sau khi rời, sinh viên có thể dùng mã để vào lại lớp ACTIVE. Thành viên REMOVED cần giảng viên hoặc admin thêm lại. Bài nộp và điểm của cả hai trạng thái được giữ lại. |

Ví dụ response join thành công

```json
{"success":true,"classId":"class-id","classCode":"SE347","className":"Kỹ thuật phần mềm","message":"Tham gia lớp học thành công"}
```

Mã tham gia sai trả `404` và body `{"success":false,"message":"Mã tham gia lớp không hợp lệ hoặc không tồn tại"}`.

## Bài tập và chấm điểm

| Route | Request và response |
| --- | --- |
| `GET /classes/:classId/assignments`, `GET /assignments/:id` | `{success,data}`. Trong danh sách STUDENT, `submissionStatus` là `NOT_SUBMITTED`, `SUBMITTED`, `LATE` hoặc `GRADED`. |
| `POST /classes/:classId/assignments`, `PUT /assignments/:id` | Nhận `title`, `description`, `startTime`, `deadline`, `maxScore`, `allowLate`, `allowResubmission` và file tùy chọn. Khi tạo cần `title` và `deadline`. Tạo trả `201`, sửa trả `200`, đều có `{success,message,data}`. |
| `DELETE /assignments/:id` | Vô hiệu hóa bài tập và giữ bài nộp. Trả `{success,message}`. |
| `POST /assignments/:id/submit` | Gửi `content` hoặc `file`. Response `{success,message,data}` với một bản nộp hiện hành cho mỗi sinh viên/bài tập. |
| `GET /assignments/:id/my-submission` | `{success,data:null}` khi chưa nộp, hoặc `{success,data}` với bài nộp của sinh viên đăng nhập. |
| `GET /assignments/:id/submissions` | `{success,data:{assignmentId,assignmentTitle,maxScore,totalSubmissions,submissions}}`. Danh sách giữ bài của thành viên từng nộp. |
| `POST /assignments/submissions/:submissionId/grade` | `{"score":8.5,"feedback":"Cần bổ sung ví dụ"}`. Response `{success,message,data}` với điểm, nhận xét, thời điểm chấm và `gradedBy` khi giảng viên chấm. |

- Gửi JSON khi chỉ có nội dung. Khi đính kèm tệp, dùng `multipart/form-data` với một trường `file` tối đa 25 MiB. Khi tạo/sửa bằng form, gửi cờ dạng chuỗi `"true"` hoặc `"false"`. Tệp vượt giới hạn trả `413`. Storage chưa cấu hình trả `503`, lỗi từ Cloudinary trả `502`. Lỗi upload rollback thao tác DB.
- Deadline phải sau giờ mở bài. Cả hai cờ mặc định là `false`. Lượt nộp đầu sau deadline chỉ hợp lệ khi bật `allowLate`. Nộp lại chỉ hợp lệ từ lúc mở đến hết hạn và khi bật `allowResubmission`. Khi nộp lại, điểm và nhận xét của phiên bản trước được xóa. Nếu chỉ sửa nội dung, tệp đã nộp vẫn được giữ.
- Giảng viên đang phụ trách lớp hoặc ADMIN mới có quyền sửa bài/chấm. Sinh viên bị chặn khi không còn là thành viên ACTIVE. Sai quyền hoặc vi phạm giờ nộp trả `403`. Bài tập bị vô hiệu hóa trả `404`.
- Điểm chấm nằm trong `[0,maxScore]` và có tối đa hai chữ số thập phân. Điểm sai trả `400`. Hạ `maxScore` xuống thấp hơn điểm đã chấm trả `409`.

Ví dụ request tạo bài tập

```json
{
  "title": "Bài tập tuần 1",
  "deadline": "2027-01-10T23:59:00+07:00",
  "maxScore": 10,
  "allowLate": false,
  "allowResubmission": true
}
```

Ví dụ các trường chính của response. Dấu thời gian được trả theo UTC.

```json
{"success":true,"message":"Tạo bài tập mới thành công","data":{"assignmentId":"assignment-id","deadline":"2027-01-10T16:59:00.000Z","maxScore":"10.00","allowLate":false,"allowResubmission":true}}
```

Nếu hạn nộp không sau giờ mở bài, API trả `400` với `{"success":false,"message":"Hạn nộp phải sau thời điểm mở bài tập"}`.

Nộp với `{"content":"Bài làm của em"}` trả `{"success":true,"message":"Nộp bài tập thành công","data":{"submissionId":"submission-id","status":"SUBMITTED","score":null}}` (các trường chính). Nếu nộp rỗng, API trả `400` và `{"success":false,"message":"Vui lòng nhập nội dung hoặc đính kèm file nộp bài"}`.

Chấm thành công trả `{"success":true,"message":"Chấm điểm bài nộp thành công","data":{"submissionId":"submission-id","status":"GRADED","score":"8.50","feedback":"Cần bổ sung ví dụ"}}` (các trường chính). Chấm vượt tối đa trả `400` và `{"success":false,"message":"Điểm số phải nằm trong khoảng từ 0 đến 10.00"}`.

## Thông báo lớp

`POST /notifications/classes/:classId` nhận `{"title":"Lịch học","message":"Học trực tuyến tuần này."}`. ADMIN hoặc giảng viên phụ trách gửi đến các sinh viên có thành viên ACTIVE. Response `201` với `{success,data}` và `data.recipientCount`. Sinh viên đọc qua `GET /notifications` và cập nhật qua `PATCH /notifications/:id/read` hoặc `PATCH /notifications/read-all`.

## Migration và kiểm thử

Flyway áp dụng V2 để bảo đảm email duy nhất khi so sánh không phân biệt chữ hoa và chữ thường, rồi áp dụng V3 để thu hồi phiên cũ khi khóa tài khoản. Kiểm tra email trùng trước khi nâng cấp DB đã có dữ liệu.

```sql
SELECT lower("email") AS normalized_email, count(*)
FROM users
GROUP BY lower("email")
HAVING count(*) > 1;
```

Nếu có kết quả, xác minh và xử lý từng tài khoản trước khi chạy migration. Migration sẽ báo lỗi nếu còn bản ghi trùng. Xem lệnh tái lập bộ kiểm thử và thiết lập CI trong [Kiểm thử nghiệp vụ](business-tests.md).
