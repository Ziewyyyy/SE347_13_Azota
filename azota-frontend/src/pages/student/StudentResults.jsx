import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getStudentExamErrorMessage, listStudentExams } from "../../services/studentExamService";
import "../../styles/StudentExams.css";

export default function StudentResults() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listStudentExams()
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(getStudentExamErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const attempted = data?.exams.filter((exam) => exam.myAttemptsCount > 0) || [];
  return (
    <div className="student-exams-page">
      <h1>Kết quả học tập</h1>
      <p className="student-exam-intro-text">Điểm và đáp án chỉ xuất hiện khi bài thi cho phép công bố.</p>
      {loading && <p role="status">Đang tải danh sách kết quả...</p>}
      {error && <p className="student-exam-error" role="alert">{error}</p>}
      {!loading && data && (attempted.length === 0 ? <p>Bạn chưa có lượt làm bài thi nào.</p> : (
        <div className="student-exam-list">
          {attempted.map((exam) => (
            <article className="student-exam-card" key={exam.examId}>
              <span className="student-exam-muted">{exam.className}</span>
              <h2>{exam.title}</h2>
              <p>Đã bắt đầu: {exam.myAttemptsCount} lượt</p>
              <Link to={`/student/results/${encodeURIComponent(exam.examId)}`}>Xem trạng thái kết quả</Link>
            </article>
          ))}
        </div>
      ))}
    </div>
  );
}
