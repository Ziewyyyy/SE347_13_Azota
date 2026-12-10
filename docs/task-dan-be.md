# Task BE-02 - Dân: ngân hàng câu hỏi, thi và kết quả

**Người phụ trách:** Trần Thanh Dân (`danttse`). **Phối hợp:** An (class membership/schema/review), Quang Anh (FE giảng viên), Hải (FE làm thi).

## Điểm xuất phát và bàn giao

Bạn đã xây khung BE, migration và phần lớn module class/subject/assignment/question/exam/dashboard/notification. Tiếp tục sở hữu `backend/src/question`, `exam` và nghiệp vụ kết quả. Bàn giao class/subject/assignment/admin cho An bằng mô tả bảng, API và điểm còn thiếu; sau bàn giao, chỉ sửa các module đó qua PR phối hợp để tránh conflict.

`exam.service.js` đã có tạo/publish đề, bắt đầu attempt, xáo trộn, lưu đáp án, nộp/chấm tự động và chấm tự luận. Tuy nhiên `autoSaveAnswer` đang kiểm tra trạng thái attempt mà chưa kiểm tra sinh viên sở hữu attempt, câu hỏi thuộc đề và hạn thời gian trong service; `logTabSwitch` cũng chưa kiểm tra chủ sở hữu. `submitExam` xử lý hết hạn khi có request, nhưng cần xác minh cơ chế đưa attempt sang AUTO_SUBMITTED khi không còn request từ trình duyệt. Những điểm này phải được xử lý trước khi FE làm thi dùng thật.

## Phạm vi và thứ tự thực hiện

### P0 - Củng cố quyền và trạng thái thi

1. Mọi API exam/attempt kiểm tra vai trò **và** quyền đối tượng: giảng viên phụ trách lớp/đề; sinh viên thuộc lớp và sở hữu attempt. `intro`, danh sách attempts, chấm tự luận, thống kê và xem kết quả không được làm lộ dữ liệu người khác.
2. Khi bắt đầu thi, BE kiểm tra trạng thái PUBLISHED, khoảng mở/đóng, thành viên ACTIVE, số lượt còn lại; request lặp không tạo thêm attempt không chủ ý. Xác định `expiresAt = min(startedAt + duration, exam.endTime)` trên server.
3. Khi tự lưu, BE từ chối attempt không thuộc người gọi, hết hạn/đã nộp, question không thuộc exam, option không thuộc question; ghi đè câu trả lời hiện hành an toàn. Trả trạng thái để Hải biết lưu thành công/thất bại.
4. Khi nộp, kiểm tra hạn trên BE, xử lý request lặp an toàn và chấm một lần; khi hết giờ mà FE mất kết nối/đóng tab, attempt cuối cùng vẫn được chuyển trạng thái và chấm từ đáp án đã lưu. Chọn cơ chế triển khai phù hợp rồi mô tả rõ trong PR.
5. Xáo trộn câu/đáp án cần ổn định cho một attempt khi refresh; không trả `isCorrect`/đáp án đúng trước lúc được phép công bố.

### P0 - Ngân hàng câu hỏi, tạo đề và chấm

1. CRUD/soft delete câu hỏi bốn loại: một đáp án, nhiều đáp án, đúng/sai, tự luận; validate số đáp án đúng, subject/difficulty/score và quyền sở hữu. Làm rõ yêu cầu “chủ đề” trong SRS nếu schema chưa có.
2. Tạo/sửa đề, chọn câu hỏi hoặc tạo mới theo contract Quang Anh; validate thời gian, duration, maxAttempts, totalScore, random, resultMode. Không để sửa/xóa đề hoặc câu hỏi làm thay đổi kết quả lịch sử đã có.
3. Chấm khách quan chính xác theo loại câu hỏi; chấm tự luận chỉ bởi giảng viên có quyền, giới hạn điểm từng câu và tổng điểm bài thi; cập nhật trạng thái/điểm sau chấm. Không công bố đáp án/điểm trước cấu hình.
4. API kết quả trả danh sách/lịch sử lần làm và chi tiết khi được phép; tách dữ liệu công khai cho sinh viên khỏi dữ liệu chấm dành cho giảng viên.

### P1 - Sau luồng thi P0

Thống kê điểm đầy đủ, thông báo bài thi/điểm, ghi chuyển tab đúng chủ sở hữu, tài liệu OpenAPI cho phần thi. Trạng thái đọc thông báo hiện đã có; API tạo thông báo lớp và tự phát sự kiện cần phối hợp An/FE trước khi nhận là xong.

## Hợp đồng cần gửi FE

- Cho Hải: mẫu response intro/start attempt (`attemptId`, câu hỏi không có đáp án đúng, `expiresAt`, `serverTime`, `savedAnswers`), payload auto-save từng loại câu, response lỗi hết giờ/đã nộp, submit/result theo `resultMode`.
- Cho Quang Anh: tạo/sửa/publish exam, thêm câu hỏi, danh sách attempts, payload chấm tự luận, các trạng thái có thể chuyển.
- Cho An: truy vấn class membership và migration dùng chung. Không trực tiếp thay đổi class service sau khi bàn giao nếu không trao đổi.

Prefix là `/api/v1`. **Có** chỉ nghĩa là route đã tồn tại; những điều kiện an toàn ở cột cuối là contract đích, chưa phải tính năng đã đạt. Auth/error/thời gian theo [kế hoạch chung](README.md#hợp-đồng-fe-be-cần-chốt-trước-khi-code).

| Nghiệp vụ | Route hiện có và request | Response hiện tại / contract cần chốt |
| --- | --- | --- |
| Question | **Có:** `GET /questions?subjectId=&type=&difficulty=&search=&page=&limit=`; `POST /questions` body `{subjectId,type,content,difficulty,defaultScore,options:[{content,isCorrect,orderIndex}]}`; `GET/PUT/DELETE /questions/:id` | GET list `{success,page,limit,total,data}`; create/update `{success,message,data}`. Type: `MULTIPLE_CHOICE/MULTIPLE_ANSWER/TRUE_FALSE/ESSAY`. Chốt `topic` của SRS và giới hạn sửa câu đã dùng trong đề. |
| Tạo/publish đề | **Có:** `GET/POST /classes/:classId/exams`; `PUT/DELETE /exams/:id`; `POST /exams/:id/questions` `{questions:[{questionId,score,orderIndex}]}`; `PATCH /exams/:id/publish` | Tạo đề: `{title,description,startTime,endTime,durationMinutes,maxAttempts,totalScore,shuffleQuestions,shuffleAnswers,resultMode}`. `resultMode`: `VIEW_IMMEDIATELY/VIEW_AFTER_CLOSE/NO_VIEW`. GET list `{success,data}`; create/update/publish `{success,message,data}`. Chốt điều kiện sửa sau publish/lượt thi. |
| Intro/start | **Có:** `GET /exams/:id/intro`; `POST /exams/:id/attempts` | Intro `{success,data:{examId,title,startTime,endTime,durationMinutes,maxAttempts,myAttemptsCount,canAttempt,activeAttemptId,serverTime,...}}`; start `{success,message,data:{attemptId,expiresAt,serverTime,questions,savedAnswers,...}}`. Chốt `canAttempt` có xét thời gian và câu hỏi/option ổn định cho một attempt. |
| Lưu/nộp | **Có:** `PATCH /exams/attempts/:attemptId/answers` `{questionId,selectedOptions?:string[],essayAnswer?:string}`; `POST /exams/attempts/:attemptId/submit` `{isAutoSubmit:boolean}` | Auto-save `{success,data:{answerId,questionId,selectedOptions,essayAnswer,updatedAt,...}}`. Submit hiện trải `{success,attemptId,status,resultMode,canViewResult,score,...}` ở top-level. **Cần sửa:** owner, question/option thuộc đề, hạn server, nộp lặp và hết giờ không có request. Chốt response idempotent với Hải. |
| Chấm/kết quả | **Có:** `GET /exams/:id/attempts`; `POST /exams/attempts/:attemptId/grade-essay` `{questionId,score}`; `GET /exams/:id/my-result` | Grade essay hiện `{success,attemptId,score,message}` top-level; my-result `{success,data:{attemptId,canViewResult,score,questions,...}}`. **Cần bổ sung/chốt:** lịch sử nhiều lượt, quyền xem danh sách attempts, điểm tối đa từng câu, khi nào trả đáp án đúng. |

**Mẫu BE phải giao FE trước khi họ nối màn hình:** một start response không có đáp án đúng; một auto-save cho câu khách quan và một cho tự luận; một submit `canViewResult:false`; một my-result sau công bố; lỗi hết giờ, sai owner và đã nộp. Dùng dữ liệu từ DB test, không viết JSON mẫu rồi coi như kết quả thực tế. Gửi đồng thời cho Hải và Quang Anh nếu đổi `question`/`exam` shape.

## Tiêu chí nghiệm thu

- [ ] TEACHER tạo đủ bốn loại câu hỏi và một bài thi, thêm câu hỏi, cấu hình và publish qua FE Quang Anh; giảng viên khác không sửa/chấm được.
- [ ] STUDENT đúng lớp bắt đầu trong khung giờ, còn lượt; ngoài giờ/khác lớp/hết lượt bị từ chối bằng BE.
- [ ] Đáp án được lưu và khôi phục sau refresh; sinh viên A không lưu/ghi chuyển tab/nộp attempt của sinh viên B bằng cách gọi API trực tiếp.
- [ ] BE chặn lưu sau hạn; hết giờ đưa attempt sang trạng thái phù hợp dù trình duyệt không gửi submit đúng lúc; submit lặp không tạo hai kết quả hoặc chấm hai lần.
- [ ] Trắc nghiệm một/nhiều đáp án và đúng/sai được chấm đúng; tự luận chỉ giảng viên có quyền chấm, điểm mỗi câu/tổng không vượt cấu hình.
- [ ] Trước lúc công bố, response cho STUDENT không lộ đáp án đúng/điểm bị ẩn; sau khi được phép, kết quả và lịch sử chính xác qua FE Hải.
- [ ] Có kiểm thử API/DB cho ca hợp lệ, sai quyền, hết hạn, refresh, request lặp và chấm điểm; PR nêu cách chạy và kết quả thật.
- [ ] Contract trong task Hải/Quang Anh và task này trùng tên field, envelope, trạng thái và quy tắc công bố; mọi thay đổi contract đã được hai FE review.

## Prompt AI gợi ý

```text
Bạn đang hoàn thiện BE thi cho Azota. Hãy đọc docs/README.md, docs/task-dan-be.md,
backend/src/exam, question, dashboard, migration và middleware auth trước khi sửa.
Lượt này chỉ làm [điền một lát cắt nhỏ, ví dụ: ràng buộc auto-save với owner,
question thuộc exam và expiresAt]. Phân tích đường đi route -> controller -> service
-> repository, kiểm tra dữ liệu nào có thể bị lộ hoặc sửa trái quyền. Giữ hợp đồng
FE đã chốt; nếu phải đổi response, nêu rõ tác động cho Hải/Quang Anh.
Thêm kiểm thử API/DB cho sinh viên đúng/sai attempt, câu sai đề, hết giờ,
request lặp. Báo file đổi, lệnh/kết quả test và giới hạn chưa xác minh.
Không sửa class/subject/assignment/admin của An nếu chưa thống nhất.
```

## PR nhỏ đề xuất

`fix/exam-attempt-access-time` → `feature/question-exam-authoring` → `feature/exam-grading-results` → `feature/exam-auto-submit`. Thứ tự có thể đổi nếu FE cần contract sớm, nhưng sửa quyền và thời hạn phải xong trước khi demo thi.
