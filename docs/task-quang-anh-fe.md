# Task FE-01 - Quang Anh: admin và giảng viên

**Người phụ trách:** Trịnh Quang Anh (`Ziewyyyy`). **Phối hợp:** An (class/subject/assignment/admin API), Dân (question/exam/grade API), Hải (route, component và quy ước giao diện chung).

## Điểm xuất phát

Bạn đã làm layout, dashboard sinh viên/giảng viên và các màn hình admin. Hiện `azota-frontend/src/pages/admin/` có giao diện nhưng các service quản trị phần lớn đọc/ghi `localStorage`; `AdminDashboard` dùng số mẫu. Các route `/teacher/classes`, `/teacher/assignments`, `/teacher/questions`, `/teacher/exams`, `/teacher/grading`, `/teacher/statistics`, `/teacher/notifications` trong `App.jsx` vẫn là placeholder. Không cần dựng lại layout; tiếp tục từ code đã có.

## Phạm vi và thứ tự thực hiện

### P0 - Admin dùng dữ liệu thật

1. Giữ giao diện admin hiện có, thay service local bằng `axiosClient` và hợp đồng API đã chốt với An: users, students, teachers, subjects, classes. Với API BE chưa có, thống nhất response rồi chờ An triển khai; không dùng mock làm fallback âm thầm.
2. Danh sách có tìm kiếm/lọc/trạng thái phù hợp; tạo/sửa/khóa/mở khóa hiển thị lỗi backend. Chỉ hiển thị thao tác mà ADMIN được phép làm.
3. Dashboard admin lấy số liệu thật từ API do An cung cấp; nếu chưa có API, hiển thị trạng thái “chưa có dữ liệu” rõ ràng, không giữ số mẫu.
4. Màn hình audit log chỉ nối API khi BE đã có; nếu chưa có, ghi chưa đạt trong PR, không hiển thị log giả như log hệ thống.

### P0 - Luồng giảng viên về lớp và bài tập

1. Thay placeholder lớp bằng danh sách lớp giảng viên phụ trách, chi tiết lớp và danh sách sinh viên. Cho phép tạo/sửa lớp trong phạm vi BE cho phép.
2. Tạo/sửa/vô hiệu hóa bài tập, upload file nếu cấu hình được; hiển thị start time, deadline, điểm tối đa và tùy chọn nộp muộn/nộp lại theo API thực tế.
3. Xem bài nộp theo bài tập, gồm trạng thái/thời gian/file/nội dung; nhập và cập nhật điểm, nhận xét. Điểm không vượt `maxScore`; hiển thị lỗi backend khi quyền hoặc dữ liệu không hợp lệ.

### P0 - Luồng giảng viên về câu hỏi và bài thi

1. Ngân hàng câu hỏi: danh sách/lọc, tạo/sửa/vô hiệu hóa; hỗ trợ các loại câu hỏi BE triển khai, độ khó và đáp án đúng. Đừng đưa đáp án đúng ra màn hình sinh viên qua component dùng chung.
2. Tạo/sửa bài thi, thêm câu hỏi từ ngân hàng, cấu hình khoảng mở/đóng, thời lượng, số lượt, random và thời điểm công bố điểm; hiển thị trạng thái DRAFT/PUBLISHED/CLOSED.
3. Xem lượt thi và chấm tự luận; sau khi chấm cập nhật tổng điểm từ backend. Tránh cho giảng viên sửa bài thi đã có lượt làm theo cách làm sai lệch kết quả lịch sử.

### P1 - Sau khi hai luồng P0 chạy được

Thống kê giảng viên và thông báo lớp bằng API thật nếu BE hỗ trợ; cải thiện responsive cho các màn hình đã hoàn thành.

## Quy tắc tích hợp

- Dùng `azota-frontend/src/api/axiosClient.js`, `ProtectedRoute` và `useAuth` hiện có; không tạo cơ chế token thứ hai.
- Chỉ một người tích hợp route vào `App.jsx` mỗi đợt. Hải báo các route sinh viên cần thêm trước khi bạn sửa file này.
- Với mỗi API, thống nhất mẫu JSON và trường hiển thị với An/Dân trước khi viết form. Hỏi BE khi tên trường/logic chưa rõ; không tự đổi schema của BE trong FE.
- Tách màn hình hoặc dịch vụ thành PR nhỏ để An/Dân có thể cung cấp API song song.

## Hợp đồng API cần chốt với BE

Prefix tất cả đường dẫn là `/api/v1`; route ghi **Có** mới xác nhận tồn tại trong code, chưa xác nhận đủ quyền và dữ liệu. Với từng màn hình, lưu một response JSON thực tế từ môi trường test vào PR. Quy ước auth/error/thời gian ở [kế hoạch chung](README.md#hợp-đồng-fe-be-cần-chốt-trước-khi-code).

| Màn hình/luồng | Route và trạng thái hiện tại | Request/response FE cần | Người chốt |
| --- | --- | --- | --- |
| Admin users | **Có:** `GET /admin/users?page=&limit=&search=&role=&status=` → `{success,page,limit,total,totalPages,users}`; `PATCH /admin/users/:userId/status` body `{status}` | Cần `userId`, role, status, tên, mã số; không nhận `passwordHash`. **Cần bổ sung:** API tạo/sửa user và hồ sơ student/teacher theo form hiện tại. | An |
| Admin subjects | **Có:** `GET /subjects?search=&status=` → `{success,total,data}`; `POST /subjects` body `{subjectCode,subjectName,credits,description}`; `PUT /subjects/:subjectId`; `DELETE /subjects/:subjectId` | Ghi `status: ACTIVE/INACTIVE`; nút “xóa” thể hiện vô hiệu hóa theo kết quả BE. | An |
| Admin/teacher classes | **Có:** `GET /classes?search=&status=&subjectId=` → `{success,totalClass,totalStudent,data}`; `POST /classes` body `{classCode,className,subjectId,teacherId,semester,academicYear}`; `PUT /classes/:classId`; `GET /classes/:classId/students` | Cần `classId`, `inviteCode`, `teacherId`, trạng thái, danh sách sinh viên. BE phải lọc lớp theo giảng viên đăng nhập, không tin `teacherId` do FE gửi. | An |
| Teacher assignments | **Có:** `GET/POST /classes/:classId/assignments`, `GET/PUT/DELETE /assignments/:id`; tạo/sửa dùng `multipart/form-data` với `file`, `title`, `description`, `startTime`, `deadline`, `maxScore`, `allowLate` | `data` bài tập có `assignmentId`, deadline, file, maxScore, trạng thái. **Cần sửa/chốt:** route PUT hiện tham chiếu `updateAssignmentSchema` nhưng controller chưa import; `allowResubmission` trong SRS/schema chưa có trong validator. | An |
| Teacher grading | **Có:** `GET /assignments/:id/submissions` → `{success,data:{assignmentId,assignmentTitle,maxScore,totalSubmissions,submissions}}`; `POST /assignments/submissions/:submissionId/grade` body `{score,feedback}` | Mỗi bài nộp cần student, content/file, submittedAt, status, score, feedback; BE từ chối điểm > max và giảng viên sai lớp. | An |
| Question bank | **Có:** `GET /questions?subjectId=&type=&difficulty=&search=&page=&limit=` → `{success,page,limit,total,data}`; `POST /questions`; `GET/PUT/DELETE /questions/:id` | POST dùng `{subjectId,type,content,difficulty,defaultScore,options:[{content,isCorrect,orderIndex}]}`; type gồm `MULTIPLE_CHOICE/MULTIPLE_ANSWER/TRUE_FALSE/ESSAY`. `topic` của SRS **cần chốt** vì schema hiện chưa có. | Dân |
| Exam authoring/grading | **Có:** `GET/POST /classes/:classId/exams`; `POST /exams/:id/questions` body `{questions:[{questionId,score,orderIndex}]}`; `PATCH /exams/:id/publish`; `GET /exams/:id/attempts`; `POST /exams/attempts/:attemptId/grade-essay` body `{questionId,score}` | POST exam dùng `{title,description,startTime,endTime,durationMinutes,maxAttempts,totalScore,shuffleQuestions,shuffleAnswers,resultMode}`. `resultMode`: `VIEW_IMMEDIATELY/VIEW_AFTER_CLOSE/NO_VIEW`. Response chấm tự luận hiện trải `attemptId,score,message` ở top-level; phải chốt quyền xem và trạng thái sau chấm. | Dân |

**Cần chốt trước PR đầu tiên:** An gửi mẫu JSON của user/subject/class/assignment, Dân gửi mẫu question/exam/attempt; Quang Anh xác nhận tên trường và lỗi form. Không dùng `users` hoặc `totalClass` như `data` nếu contract chưa đổi. Dashboard admin và audit log hiện chưa có API đủ dùng: đánh dấu **Cần bổ sung**, không gọi route tưởng tượng.

## Tiêu chí nghiệm thu

- [ ] ADMIN tạo/sửa/khóa tài khoản, quản lý môn và lớp qua API; mở trình duyệt khác vẫn thấy cùng dữ liệu.
- [ ] Các màn hình admin không còn dùng `localStorage` làm nguồn dữ liệu nghiệp vụ; số dashboard là dữ liệu thật hoặc báo chưa hỗ trợ rõ ràng.
- [ ] TEACHER chỉ thấy lớp/bài tập/bài thi thuộc quyền; giảng viên khác không xem hoặc sửa được qua thao tác FE, đồng thời API đã được BE kiểm tra.
- [ ] TEACHER tạo bài tập, STUDENT nộp (FE của Hải), TEACHER xem bài và chấm; điểm/nhận xét hiện lại sau refresh.
- [ ] TEACHER tạo đủ loại câu hỏi đã chốt, tạo/publish đề, thấy lượt thi và chấm tự luận; dữ liệu lưu lại sau refresh.
- [ ] Form xử lý tải/rỗng/lỗi/validation; deadline và giờ thi hiển thị nhất quán theo giờ Việt Nam, request gửi thời điểm theo hợp đồng API.
- [ ] `npm run lint` và `npm run build` pass; PR có ảnh giao diện và hướng dẫn chạy luồng test.
- [ ] PR đính kèm mẫu request/response thật cho mỗi màn hình đã nối; không còn chỗ tự suy ra tên field từ dữ liệu mock.

## Prompt AI gợi ý

```text
Bạn đang làm FE React/Vite cho Azota. Hãy đọc docs/README.md, docs/task-quang-anh-fe.md,
azota-frontend/src/App.jsx, các trang admin/teacher và service hiện có trước khi sửa.
Lượt này chỉ thực hiện [điền một lát cắt nhỏ, ví dụ: nối SubjectManagement với API thật].
Giữ layout và axiosClient hiện tại. Đối chiếu route/response BE, chỉ ra API thiếu trước khi
code; không tự dựng dữ liệu mock hoặc ghi nghiệp vụ vào localStorage. Hoàn thành cả loading,
empty, error, validation và kiểm tra quyền hiển thị. Sau khi sửa, chạy lint/build,
liệt kê file đã đổi, kết quả kiểm tra và kịch bản thử bằng ADMIN/TEACHER.
Không sửa các trang sinh viên mà Hải đang phụ trách, trừ khi đã thống nhất route chung.
```

## PR nhỏ đề xuất

`feature/admin-api-integration` → `feature/teacher-class-assignment` → `feature/teacher-question-exam` → `feature/teacher-grading`. Mỗi PR ghi các API BE cần có để reviewer chạy lại được.
