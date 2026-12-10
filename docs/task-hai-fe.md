# Task FE-02 - Hải: xác thực và luồng sinh viên

**Người phụ trách:** Nguyễn Quốc Hải (`UmiKuni`). **Phối hợp:** An (class/assignment/auth API), Dân (attempt/result API), Quang Anh (route và UI chung).

## Điểm xuất phát

Bạn đã kết nối đăng ký, đăng nhập, quên mật khẩu, phục hồi phiên và hồ sơ với BE trong `authService`, `AuthContext`, `axiosClient` và các trang auth. Trang `ProfilePage` hiện chủ yếu chỉ xem. `StudentDashboard` vẫn lấy dữ liệu mẫu từ `studentService`; `/student/classes`, `/student/assignments`, `/student/exams`, `/student/results`, `/student/notifications` trong `App.jsx` vẫn là placeholder.

## Phạm vi và thứ tự thực hiện

### P0 - Hoàn thiện phần đã làm

1. Thêm giao diện sửa hồ sơ/avatar và đổi mật khẩu bằng API hiện có; kiểm tra form, báo lỗi và làm mới thông tin trong `AuthContext` sau khi lưu.
2. Thay dữ liệu dashboard sinh viên bằng API thật khi endpoint đủ; số liệu không có API thì trình bày là chưa hỗ trợ, không giữ mock.
3. Rà logout/refresh token khi hết hạn, tài khoản LOCKED/DISABLED và route theo vai trò sau refresh. Bàn giao lỗi BE phát hiện cho An.

### P0 - Lớp và bài tập sinh viên

1. Danh sách lớp đã tham gia, chi tiết lớp và nhập mã tham gia; thông báo rõ mã sai, lớp đóng, đã tham gia. Nếu hỗ trợ rời lớp thì hiển thị điều kiện/ràng buộc từ BE.
2. Danh sách bài tập theo lớp, chi tiết có file/điểm tối đa/deadline/trạng thái; nộp nội dung hoặc file theo API. Không cho thao tác nộp nếu BE trả không hợp lệ và hiển thị lý do.
3. Sau nộp, hiển thị thời gian, trạng thái SUBMITTED/LATE/GRADED, điểm và phản hồi; refresh vẫn đúng. Tùy chọn nộp lại chỉ xuất hiện khi BE cho phép.

### P0 - Làm bài thi và kết quả

1. Danh sách/giới thiệu bài thi của lớp, trạng thái mở/đóng, số lượt còn lại; bắt đầu lượt làm qua BE.
2. Màn hình làm bài hiển thị thời gian còn lại từ `expiresAt` và `serverTime` do BE trả, lưu đáp án khi thay đổi hoặc theo cơ chế đã chốt, khôi phục đáp án sau refresh. Hiển thị trạng thái đang lưu/lưu lỗi và thử lại an toàn.
3. Cảnh báo câu chưa trả lời khi người dùng chủ động nộp. Khi hết giờ, gọi nộp tự động; BE phải xử lý thời gian độc lập. Không dựa vào đồng hồ FE làm nguồn quyết định duy nhất.
4. Hiển thị kết quả/lịch sử theo `resultMode`; không hiện điểm, đáp án đúng hoặc chi tiết khi BE chưa cho phép. Đối chiếu cấu hình công bố với Dân.

### P1 - Sau khi hai luồng P0 chạy được

Màn hình thông báo, đánh dấu đã đọc, responsive và trải nghiệm mạng chập chờn cho luồng thi.

## Quy tắc tích hợp

- Dùng `axiosClient`/token storage hiện tại. Không tạo client API hoặc localStorage nghiệp vụ mới.
- Chốt với Dân trước khi dựng màn hình thi: payload câu trả lời từng loại, `attemptId`, `expiresAt`, response sau nộp, lỗi hết giờ, chế độ công bố. Chốt với An payload nộp file và trạng thái bài tập.
- Quang Anh điều phối thay đổi route `App.jsx`: gửi danh sách route cần thêm và component tương ứng để tránh conflict.
- FE phải phục hồi được giao diện từ dữ liệu backend sau refresh; không chỉ lưu đáp án trong React state.

## Hợp đồng API cần chốt với BE

Prefix là `/api/v1`. Route ghi **Có** nghĩa là có trong code, chưa bảo đảm đủ kiểm tra quyền/trạng thái. Auth/error/thời gian theo [kế hoạch chung](README.md#hợp-đồng-fe-be-cần-chốt-trước-khi-code). Hải gửi An/Dân một mẫu JSON thực tế cho mỗi màn hình trước khi gỡ mock.

| Luồng | Route và request hiện có | Response/quy tắc FE cần chốt |
| --- | --- | --- |
| Hồ sơ và mật khẩu | **Có:** `GET /auth/me`; `PUT /auth/profile` dùng `multipart/form-data` với `fullName`, `avatar`; `POST /auth/change-password` body `{oldPassword,newPassword}` | `GET /me` trả `{success,data:user}`, `PUT /profile` trả `{success,message,data:user}`; cập nhật `AuthContext` từ response hoặc gọi lại `/me`. Không gửi role/mã định danh để tự sửa. |
| Lớp | **Có:** `GET /classes` → `{success,totalClass,totalStudent,data}`; `POST /classes/join` body `{inviteCode}`; `GET /classes/:classId`; `POST /classes/:classId/leave` | Chỉ lớp có membership ACTIVE; join lặp/mã sai/lớp đóng cần mã lỗi rõ. `GET /classes/:classId` hiện cần An siết quyền đối tượng trước khi dùng. |
| Bài tập | **Có:** `GET /classes/:classId/assignments`; `GET /assignments/:id`; `POST /assignments/:id/submit` dùng `multipart/form-data` với `content`, `file`; `GET /assignments/:id/my-submission` | Response nộp `{success,message,data:submission}`, bài chưa nộp có `data:null`. **Cần chốt:** trạng thái NOT_SUBMITTED do FE suy từ null hay BE trả, `allowResubmission` và URL/link GitHub có được phép qua `content` không. |
| Danh sách/giới thiệu thi | **Có:** `GET /classes/:classId/exams`; `GET /exams/:id/intro` | Intro trả `{success,data:{examId,title,startTime,endTime,durationMinutes,maxAttempts,myAttemptsCount,canAttempt,activeAttemptId,serverTime,...}}`. `canAttempt` hiện chưa phản ánh đầy đủ thời gian; chờ Dân sửa/chốt trước khi chỉ dựa vào cờ này. |
| Bắt đầu và tự lưu | **Có:** `POST /exams/:id/attempts` không cần body; `PATCH /exams/attempts/:attemptId/answers` body `{questionId,selectedOptions?:string[],essayAnswer?:string}` | Start trả `data:{attemptId,expiresAt,serverTime,questions,savedAnswers,...}`. FE không thấy `isCorrect`. **Cần sửa/chốt:** BE phải kiểm tra owner, question/option thuộc đề và hết giờ; FE dựa vào `updatedAt`/response để báo đã lưu. |
| Nộp và kết quả | **Có:** `POST /exams/attempts/:attemptId/submit` body `{isAutoSubmit:boolean}`; `GET /exams/:id/my-result` | Submit hiện trả `{success,attemptId,status,resultMode,canViewResult,score,...}` ở top-level; my-result trả `{success,data:{canViewResult,score,questions,...}}`. **Cần chốt:** nộp lặp, auto-submit khi đóng tab, danh sách/lịch sử nhiều lượt (chưa có route riêng). |

**Các lỗi/response phải thử cùng An/Dân:** `400` dữ liệu sai, `401` hết phiên, `403` sai vai trò/sai lớp/hết giờ, `404` không tìm thấy, `409` trùng join nếu áp dụng. Đừng coi mã này là đã đảm bảo cho mọi route trước khi chạy thử.

## Tiêu chí nghiệm thu

- [ ] STUDENT sửa hồ sơ/đổi mật khẩu được; dữ liệu mới xuất hiện sau reload. Đăng xuất/refresh token hoạt động theo cơ chế hiện có.
- [ ] STUDENT tham gia lớp bằng mã, thấy lớp và bài tập đúng quyền; mã sai/lớp đóng/đã tham gia trả thông báo phù hợp.
- [ ] STUDENT nộp nội dung hoặc file, xem trạng thái và điểm/nhận xét sau giảng viên chấm; refresh hoặc đổi trình duyệt không làm mất bài nộp.
- [ ] STUDENT bắt đầu bài thi hợp lệ, thấy timer từ hạn BE, trả lời cả câu khách quan và tự luận, refresh khôi phục câu đã lưu.
- [ ] Nộp chủ động và hết giờ đều đưa lượt làm về trạng thái đúng; lỗi lưu mạng được báo, không hiển thị thành công giả.
- [ ] Chỉ xem điểm/đáp án khi chế độ công bố cho phép; trường hợp hết lượt, ngoài giờ, không thuộc lớp được hiển thị rõ.
- [ ] `npm run lint` và `npm run build` pass; PR có ảnh màn hình và kịch bản kiểm thử bằng tài khoản STUDENT.
- [ ] FE và BE đã xác nhận mẫu JSON start/auto-save/submit/result, kể cả ca `canViewResult:false` và bài chưa nộp.

## Prompt AI gợi ý

```text
Bạn đang làm FE sinh viên cho Azota. Hãy đọc docs/README.md, docs/task-hai-fe.md,
App.jsx, axiosClient, AuthContext, authService và các route BE liên quan.
Lượt này chỉ làm [điền một lát cắt nhỏ, ví dụ: tham gia lớp bằng mã và xem lớp].
Giữ luồng auth đã có. Xác nhận contract API với mã BE hiện tại; nếu thiếu endpoint,
ghi rõ request/response mong muốn để An hoặc Dân xử lý. Không dùng mock/localStorage
làm nguồn dữ liệu nghiệp vụ. Xử lý loading, empty, error, refresh và quyền truy cập.
Chạy lint/build; báo file thay đổi, kết quả và cách thử thành công/thất bại.
Không sửa màn hình admin/teacher do Quang Anh phụ trách.
```

## PR nhỏ đề xuất

`feature/student-profile` → `feature/student-class-assignment` → `feature/student-exam-attempt` → `feature/student-results`. Với màn hình thi, PR nên tách phần bắt đầu/lưu và phần nộp/kết quả để dễ review.
