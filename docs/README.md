# Kế hoạch hoàn thành Azota - nhóm 13

Tài liệu này chia phần việc tiếp theo thành **bốn task có người chịu trách nhiệm**. Phân công dựa trên code và lịch sử commit đã có đến ngày 11/12/2026, không tính giao diện dùng mock/`localStorage` hoặc API chưa chạy qua luồng thật là hoàn thành.

| Task | Người phụ trách | Phạm vi chính | Làm việc trực tiếp với |
| --- | --- | --- | --- |
| [FE admin và giảng viên](task-quang-anh-fe.md) | Trịnh Quang Anh (`Ziewyyyy`) | Admin, lớp/bài tập giảng viên, ngân hàng câu hỏi, tạo đề, chấm điểm | An, Dân |
| [FE xác thực và sinh viên](task-hai-fe.md) | Nguyễn Quốc Hải (`UmiKuni`) | Xác thực/hồ sơ, lớp/bài tập sinh viên, làm thi, kết quả | An, Dân |
| [BE lớp, bài tập và quản trị](task-an-be.md) | Lê Văn An (`LeVanAnUITK19`) | Class, subject, assignment, admin, tích hợp và kiểm thử API/DB | Quang Anh, Hải |
| [BE câu hỏi và bài thi](task-dan-be.md) | Trần Thanh Dân (`danttse`) | Question, exam, attempt, chấm thi, result | Quang Anh, Hải |

## Mục tiêu bàn giao chung

1. **Luồng bài tập:** admin/giảng viên có lớp hợp lệ → sinh viên tham gia → giảng viên giao bài → sinh viên nộp → giảng viên chấm → sinh viên thấy điểm/nhận xét.
2. **Luồng bài thi:** giảng viên tạo câu hỏi/đề và publish → sinh viên đúng lớp bắt đầu, làm, lưu, nộp hoặc hết giờ → hệ thống chấm khách quan → giảng viên chấm tự luận → sinh viên xem kết quả đúng cấu hình.
3. **Quản trị thật:** admin quản lý tài khoản, môn và lớp qua PostgreSQL; dữ liệu đồng nhất khi đổi trình duyệt/đăng nhập lại.

Đây là thứ tự ưu tiên. Thông báo, thống kê chi tiết, audit log và tính năng nice-to-have chỉ nhận là hoàn thành sau khi hai luồng cốt lõi chạy được. Nếu thiếu thời gian, ghi rõ phần chưa đạt SRS trong báo cáo thay vì trình bày mock như chức năng thật.

## Hợp đồng FE-BE cần chốt trước khi code

Mỗi cặp FE-BE ghi ngắn gọn trong PR hoặc tài liệu API: endpoint và HTTP method; vai trò được phép; request (kể cả file); response thành công; mã lỗi/trạng thái; một mẫu JSON; điều kiện phân trang/lọc; quy tắc thời gian UTC/hiển thị giờ địa phương. Sử dụng prefix hiện tại `/api/v1` và `axiosClient` có sẵn. **Không coi route hiện tại là đã đáp ứng toàn bộ SRS**; đối chiếu service, repository và migration trước khi dùng.

Mỗi [task FE admin/giảng viên](task-quang-anh-fe.md), [FE sinh viên](task-hai-fe.md), [BE lớp/bài tập/admin](task-an-be.md), [BE thi](task-dan-be.md) có mục **Hợp đồng API** riêng. Ký hiệu **Có** nghĩa là route đã tồn tại trong code, chưa có nghĩa đã chạy đúng với DB; **Cần bổ sung** nghĩa là chưa có route hoặc response đủ cho màn hình; **Cần sửa/chốt** nghĩa là route có nhưng hành vi/schema cần thống nhất trước khi FE phụ thuộc. Người làm BE cập nhật hợp đồng trong cùng PR khi thực thi khác với tài liệu này; người làm FE review thay đổi đó trước khi merge.

Quy ước chung hiện tại: request bảo vệ dùng `Authorization: Bearer <accessToken>` qua `axiosClient`; multipart dùng trường file `file` cho bài tập và `avatar` cho hồ sơ. Phần lớn response thành công là `{ "success": true, "data": ... }`, nhưng một số route trải các trường ra top-level (`GET /classes`, `GET /questions`, `POST /exams/attempts/:attemptId/submit`). **Không ép FE đoán một envelope chung** trước khi An và Dân thống nhất việc chuẩn hóa. Error từ middleware là `{ "success": false, "message": "..." }`; lỗi Zod thêm `errors: [{ "field": "...", "message": "..." }]`. Gửi thời gian ở dạng ISO 8601 có múi giờ, BE lưu/so sánh theo thời gian server, FE hiển thị theo Asia/Ho_Chi_Minh. Mã `400/401/403/404/409` trong các task là mục tiêu cần xác nhận bằng test, không mặc nhiên route nào cũng đang trả đúng.

Các cặp bàn giao chính:

- **An ↔ Hải:** tham gia lớp, danh sách lớp/bài tập, nộp bài, xem bài nộp.
- **An ↔ Quang Anh:** môn/lớp/admin, giao bài, danh sách bài nộp và chấm bài.
- **Dân ↔ Quang Anh:** câu hỏi, tạo/publish đề, danh sách lượt thi, chấm tự luận.
- **Dân ↔ Hải:** bắt đầu lượt thi, đồng hồ, lưu đáp án, nộp, xem kết quả.

Quang Anh điều phối thay đổi `azota-frontend/src/App.jsx` để tránh hai nhánh FE sửa route xung đột. An và Dân thống nhất migration mới và quyền truy cập dữ liệu giữa các module; mỗi migration đã merge thì tạo file tiếp theo, không sửa migration đã chạy trên máy các thành viên.

## Thứ tự PR đề xuất

1. **Chốt và sửa hợp đồng API còn thiếu** cho lớp/bài tập và exam/attempt. FE có thể dựng màn hình song song bằng mẫu response đã thống nhất.
2. **Luồng bài tập** chia thành PR nhỏ: class/join; assignment/submission; grading/result; FE tương ứng.
3. **Luồng bài thi** chia thành PR: question/exam authoring; attempt/auto-save/timer; auto/manual grade/result; FE tương ứng.
4. **Admin dữ liệu thật và dashboard:** thay mock/`localStorage`, bổ sung API còn thiếu, kiểm thử quyền.
5. **Nghiệm thu liên vai trò:** ba tài khoản ADMIN/TEACHER/STUDENT, dữ liệu PostgreSQL và các tình huống lỗi; sau đó mới nhận phần mở rộng.

## Định nghĩa hoàn thành cho mọi task

- Dữ liệu nghiệp vụ đọc/ghi qua backend và PostgreSQL; refresh hoặc đổi trình duyệt không làm mất dữ liệu. `localStorage` chỉ dùng cho phiên/token khi phù hợp, không làm nguồn sự thật của môn/lớp/bài làm/điểm.
- Backend kiểm tra quyền theo vai trò **và** quyền với đối tượng cụ thể; FE ẩn nút không thay thế kiểm tra quyền backend.
- Có trạng thái tải, rỗng, lỗi, thành công ở màn hình; dữ liệu nhạy cảm và đáp án đúng chỉ hiển thị khi được phép.
- PR nêu rõ yêu cầu SRS liên quan, cách chạy, tài khoản test, các trường hợp thành công/thất bại, ảnh màn hình nếu sửa FE, và giới hạn còn lại.
- FE chạy `npm run lint` và `npm run build` sau `npm ci`. BE chạy kiểm tra cú pháp **và** toàn bộ [test nghiệp vụ API với PostgreSQL](business-tests.md). CI có check tổng hợp `Merge checks` để cấu hình điều kiện merge. CI xanh xác nhận các ca đã viết pass, chưa chứng minh toàn bộ SRS đã hoàn thành.
- Người khác trong nhóm chạy lại được luồng từ README và dữ liệu test, không dựa vào dữ liệu chỉ tồn tại trên máy người làm.

## Làm việc với AI

1. Dán prompt ở task của mình, kèm đường dẫn repo và yêu cầu AI **đọc mã hiện có trước khi sửa**. Chỉ giao một PR nhỏ mỗi lượt; kiểm tra diff trước khi nhận.
2. Cung cấp SRS nếu cần đối chiếu chi tiết. SRS là đặc tả yêu cầu, không phải bằng chứng code đã hoàn thành.
3. Không dán `.env`, token, mật khẩu, OTP, dữ liệu cá nhân thật vào prompt/PR. Dùng `.env.example` và tài khoản test.
4. Yêu cầu AI đưa ví dụ request/response thực tế, nêu file đã sửa, lệnh kiểm tra và kết quả. Nếu chưa chạy DB hoặc chưa xác minh, phải ghi “chưa kiểm thử”, không suy đoán.
5. Review đặc biệt kỹ các thay đổi về quyền, điểm, deadline, trạng thái bài thi, migration và xóa dữ liệu. Người phụ trách vẫn chịu trách nhiệm nghiệm thu, kể cả khi AI viết code.

## Nguồn đối chiếu

- SRS v1.0 của nhóm: mục 4 (FR), mục 6 (BR), mục 14 (ưu tiên), mục 15 (15 tiêu chí nghiệm thu). Bản PDF do nhóm cung cấp ở ngoài repo.
- [README gốc](../README.md), [CI](../.github/workflows/ci.yml), [route FE](../azota-frontend/src/App.jsx), [route BE](../backend/src/app.js), [migration](../backend/migrations/V1__init_schema.sql).
- Lịch sử commit: [GitHub](https://github.com/Ziewyyyy/SE347_13_Azota/commits/main/). Tên tài khoản trên GitHub là `Ziewyyyy` và `UmiKuni`.
