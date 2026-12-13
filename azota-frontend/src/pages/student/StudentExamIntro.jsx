import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getStudentExamErrorMessage, getStudentExamIntro } from "../../services/studentExamService";
import "../../styles/StudentExams.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";

export default function StudentExamIntro() {
  const { examId } = useParams();
  return <ExamIntroContent key={examId} examId={examId} />;
}

function ExamIntroContent({ examId }) {
  const navigate = useNavigate();
  const [intro, setIntro] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getStudentExamIntro(examId)
      .then((result) => { if (active) setIntro(result); })
      .catch((requestError) => { if (active) setError(getStudentExamErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [examId]);

  const serverNow = intro ? new Date(intro.serverTime).getTime() : 0;
  const isOpen = intro && intro.status === "PUBLISHED" && serverNow >= new Date(intro.startTime).getTime() && serverNow <= new Date(intro.endTime).getTime();
  const canStart = intro && (intro.activeAttemptId || (intro.canAttempt && isOpen));

  return (
    <div className="student-exams-page">
      <Link className="student-exam-back" to="/student/exams">← Bài kiểm tra</Link>
      {loading && <p role="status">Đang tải thông tin bài thi...</p>}
      {error && <p className="student-exam-error" role="alert">{error}</p>}
      {!loading && intro && (
        <section className="student-exam-card">
          <h1>{intro.title}</h1>
          <p className="student-exam-description">{intro.description || "Không có mô tả."}</p>
          <dl className="student-exam-details">
            <div><dt>Mở từ</dt><dd>{formatDate(intro.startTime)}</dd></div>
            <div><dt>Đóng lúc</dt><dd>{formatDate(intro.endTime)}</dd></div>
            <div><dt>Thời lượng</dt><dd>{intro.durationMinutes} phút</dd></div>
            <div><dt>Số lượt</dt><dd>{intro.myAttemptsCount}/{intro.maxAttempts} đã dùng</dd></div>
          </dl>
          {canStart ? (
            <button type="button" onClick={() => navigate(`/student/exams/${encodeURIComponent(examId)}/attempt`)}>
              {intro.activeAttemptId ? "Tiếp tục lượt làm" : "Bắt đầu làm bài"}
            </button>
          ) : <p className="student-exam-notice">{intro.status !== "PUBLISHED" || serverNow > new Date(intro.endTime).getTime() ? "Bài thi đã đóng." : serverNow < new Date(intro.startTime).getTime() ? "Chưa đến giờ mở bài thi." : "Bạn đã dùng hết số lượt làm bài."}</p>}
          {intro.myAttemptsCount > 0 && <p><Link to={`/student/results/${encodeURIComponent(examId)}`}>Xem kết quả hoặc trạng thái lượt làm</Link></p>}
        </section>
      )}
    </div>
  );
}
