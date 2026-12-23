# Kiểm thử nghiệp vụ và điều kiện merge

Bộ test dùng Node.js 22 `node:test`, HTTP thật đến Express và PostgreSQL 16. Test gọi route/controller/service/repository, kiểm tra response và dữ liệu đã lưu. Không mock database hoặc bỏ qua test nghiệp vụ bị lỗi. Source: [business.test.cjs](../backend/test/business.test.cjs), [DB/fixture helper](../backend/test/support/database.cjs), [CI](../.github/workflows/ci.yml).

Phiên bản đầu ngày 11/12/2026 có 94 ca chạy, không skip/todo. Khi bộ test làm lộ lỗi đang có, PR này sửa quyền theo lớp/lượt thi, hạn lưu/nộp, điều kiện nộp lại, import validator sửa bài tập, refresh token trùng và giới hạn điểm tự luận. Đây là các sửa lỗi BE đi kèm test, cần review cùng thay đổi workflow.

BE-01 bổ sung 13 ca, đưa tổng số lên 115. Các ca mới kiểm tra quản trị tài khoản, nhật ký và dashboard, join lớp/nộp bài đồng thời, quyền khi đổi giảng viên, nộp lại bài đã chấm và rollback khi upload lỗi. [Hợp đồng API BE-01](an-backend-api.md)

## Chạy trên máy cá nhân

Yêu cầu Node.js 22, npm và PostgreSQL 16. Nếu dùng Docker, chạy từ gốc repo:

```powershell
docker compose -f backend/docker-compose.test.yml up -d --wait
cd backend
npm ci
$env:TEST_DATABASE_URL = 'postgresql://postgres:azota-test-local@127.0.0.1:55432/azota_test'
npm test
# Xuất thêm báo cáo JUnit XML giống CI:
npm run test:ci
```

Dừng DB test sau khi làm xong (từ gốc repo):

```powershell
docker compose -f backend/docker-compose.test.yml down
```

Nếu đã có PostgreSQL, tạo **database riêng tên `azota_test` hoặc `azota_test_*`**, gán `TEST_DATABASE_URL` và chạy hai lệnh test như trên. Test không đọc `.env` ứng dụng và không dùng `DATABASE_URL` làm đầu vào. Thiếu URL hoặc database sai tên thì fail ngay. Mỗi lần chạy tạo schema ngẫu nhiên, áp dụng các SQL migration `V<number>__*.sql` theo thứ tự, seed tài khoản test và dọn schema trong hook cuối. Không dùng bảng ở `public` để chứa dữ liệu test; chỉ extension `uuid-ossp` dùng chung trong DB test. Nếu tiến trình bị kill cứng, schema `azota_ci_*` có thể còn trong DB test và được người phát triển dọn sau.

`npm test` chạy toàn bộ test, không cần khởi động backend riêng. Test tự mở Express ở cổng ngẫu nhiên rồi đóng sau khi chạy. Tài khoản, password và JWT key trong fixture chỉ dùng cho test. Email/Cloudinary không được gọi ra ngoài trong suite này.

## Quy tắc được kiểm tra

Mã ở tên test là mã ca kiểm thử; một số mã có nhiều biến thể. Đây là kiểm thử hành vi tương ứng các nhóm FR/BR, không phải chứng nhận toàn bộ SRS đã hoàn thành.

| Nhóm | Các hành vi và trường hợp lỗi chính |
| --- | --- |
| AUTH, USER, ADMIN | Thiếu/sai/hết hạn token; login email/mã số; sai password; LOCKED/DISABLED; validate input; refresh/logout; đăng ký bằng OTP hợp lệ/hết hạn, hash password, không tự đăng ký ADMIN; reset password thu hồi refresh session; sửa tên không sửa role/mã; lọc/phân trang user; khóa/mở khóa; nhiều lần login không trùng refresh token. |
| SUBJECT, CLASS | Tạo/sửa/tìm môn; mã trùng; ADMIN-only; vô hiệu hóa giữ lịch sử; tạo lớp và invite code; join sai mã/lớp đóng/join lặp; LEFT/REMOVED và join lại; chỉ thấy lớp đúng quyền; chống sửa/xem lớp người khác; giữ bài nộp khi xóa thành viên. |
| ASSIGN, GRADE | Tạo/sửa bài tập; validation; xem/nộp đúng lớp; bài chưa nộp; nộp rỗng; trước giờ/sau deadline; LATE; cấm nộp lại khi tắt; một bài nộp hiện hành; điểm âm/vượt tối đa; nhận xét và thời điểm chấm; soft delete giữ bài nộp. |
| QUESTION, EXAM | Tạo bốn loại câu hỏi; kiểm tra đáp án đúng; quyền sửa/xóa mềm; tạo DRAFT; thời gian không hợp lệ; đề không câu hỏi không publish; thêm câu hỏi rồi publish. |
| ATTEMPT, ANTI | Start/resume, không lộ đáp án đúng; chặn ngoài giờ, DRAFT/CLOSED, khác lớp, hết lượt; upsert và khôi phục đáp án; chặn sai chủ lượt thi/câu sai đề/option sai câu/hết hạn; ghi chuyển tab đúng chủ; submit lặp tuần tự không nhân kết quả. |
| EXAM-GRADE, RESULT | Chấm đúng/sai MC/MA/TF; MA chọn thiếu không được trọn điểm; câu bỏ trống; AUTO_SUBMITTED khi server xác định đã hết giờ ở request submit; tự luận/chấm đúng giảng viên/giới hạn điểm; chờ các câu tự luận còn lại và chặn tổng vượt tối đa; NO_VIEW/VIEW_AFTER_CLOSE/VIEW_IMMEDIATELY. |
| NOTIFY, STAT | Chỉ thông báo của người nhận, đánh dấu đọc và giữ trạng thái; số liệu thi từ điểm đã lưu; chặn giảng viên xem thống kê/lượt thi người khác; dashboard đếm lớp của mình. |

## Phạm vi cần bổ sung theo tính năng

- Chưa thay thế nghiệm thu FE hoặc kiểm thử trình duyệt giữa ba vai trò. Chưa kiểm thử file tải lên Cloudinary thật, email OTP được gửi thật, responsive, tải 100 người dùng, backup/restore hoặc triển khai HTTPS.
- Đề thi vẫn cần kiểm tra tự nộp khi trình duyệt ngừng gửi request, request nộp thi song song, thứ tự câu hỏi sau refresh, snapshot đề lịch sử và lịch sử nhiều lượt thi. Audit ngoài thao tác quản trị tài khoản thuộc phạm vi tiếp theo.
- Migration SQL được chạy thật trong schema test, nhưng test không kiểm tra checksum/lifecycle Flyway trên DB đã nâng cấp. Cần thử nâng cấp migration ở PR thay đổi schema.
- `ASSIGN-08` kiểm tra nộp lại có cấu hình và chỉ có một bài nộp; `ATTEMPT-10` kiểm tra nộp lặp tuần tự hiện trả 400 lần hai và không đổi kết quả. Khi chuyển sang response idempotent 200 hoặc thêm chống request đồng thời, cập nhật contract và test cùng một PR.

## CI chạy khi nào

- PR nhắm `main` và push vào `main`: job `Detect changed paths` xác định phần thay đổi.
- BE đổi: `Backend syntax` và **toàn bộ** `Backend business tests` chạy với DB PostgreSQL service riêng.
- FE đổi: `Frontend lint and build` chạy. Sửa workflow thì cả BE và FE đều chạy. Chỉ docs đổi thì các check ứng dụng được skip.
- `workflow_dispatch` dùng để chạy toàn bộ check thủ công.
- `Merge checks` luôn chạy, chỉ xanh khi phát hiện thay đổi thành công và mọi check cần chạy đều thành công. Check bị hủy hoặc lỗi không được tính là pass. Không dùng `continue-on-error` cho test nghiệp vụ.
- Báo cáo JUnit `backend-business-test-results` được upload kể cả khi test fail; xem Actions của PR để tìm tên ca và lỗi. Hỏng DB/migration/setup cũng phải làm job đỏ.

## Thêm điều kiện merge cho main

Sau khi workflow mới đã xuất hiện trong một lần chạy PR, người có quyền quản trị repo vào GitHub **Settings → Rules → Rulesets**, sửa rule bảo vệ `main` (hoặc Branch protection nếu repo dùng cơ chế cũ):

1. Yêu cầu Pull Request trước khi merge và review theo quy ước nhóm.
2. Bật **Require status checks to pass** và chọn check tên chính xác **`Merge checks`** từ GitHub Actions.
3. Nếu nhóm yêu cầu kiểm tra trên `main` mới nhất, bật **Require branches to be up to date before merging**.
4. Giữ các quy tắc bảo vệ hiện có. Không cần bắt buộc riêng job theo đường dẫn vì các job đó có thể hợp lệ khi skip; `Merge checks` tổng hợp kết quả cần thiết.

Tài liệu này hướng dẫn cấu hình; push workflow không tự thay đổi ruleset GitHub. Người quản trị vẫn phải chọn required check.

## Thêm test ở mỗi PR

Đọc task thành viên và hợp đồng API trước khi viết ca kiểm thử. Tạo dữ liệu riêng qua helper, gọi API bằng vai trò thích hợp, assert response **và** dữ liệu được giữ/ngăn thay đổi. Với bug, test phải thể hiện hành vi mong muốn theo nghiệp vụ; không đổi expected thành hành vi sai đang có để cho pass. Không commit `.only`, `.skip` hoặc giảm gate để né lỗi. Nếu thêm module/test file, cập nhật lệnh `test` và `test:ci` để suite mới thực sự được chạy.
