import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getStudentExamErrorMessage, listStudentExams } from "../../services/studentExamService";
import "../../styles/StudentExams.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";

export default function StudentExams() {
  const [data, setData] = useState(null);
  const [classId, setClassId] = useState("");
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

  const exams = data?.exams.filter((exam) => !classId || exam.classId === classId) || [];
  return (
    <div className="student-exams-page">
      <h1>Bài kiểm tra</h1>
      <p className="student-exam-intro-text">Chọn bài thi để xem điều kiện và số lượt làm còn lại.</p>
      {loading && <p role="status">Đang tải bài thi...</p>}
      {error && <p className="student-exam-error" role="alert">{error}</p>}
      {!loading && data && (
        <>
          {data.classes.length === 0 ? <p>Bạn chưa tham gia lớp nào. <Link to="/student/classes">Xem lớp học</Link></p> : (
            <>
              <label className="student-exam-filter" htmlFor="student-exam-class">Lớp học
                <select id="student-exam-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
                  <option value="">Tất cả lớp</option>
                  {data.classes.map((room) => <option key={room.classId} value={room.classId}>{room.className}</option>)}
                </select>
              </label>
              {exams.length === 0 ? <p>Chưa có bài thi trong lớp đã chọn.</p> : (
                <div className="student-exam-list">
                  {exams.map((exam) => (
                    <article className="student-exam-card" key={exam.examId}>
                      <span className="student-exam-muted">{exam.className}</span>
                      <h2>{exam.title}</h2>
                      <p>Mở: {formatDate(exam.startTime)} · Đóng: {formatDate(exam.endTime)}</p>
                      <p>Thời lượng: {exam.durationMinutes} phút · Đã dùng: {exam.myAttemptsCount}/{exam.maxAttempts} lượt</p>
                      <p>Trạng thái: {exam.status === "PUBLISHED" ? "Đã công bố" : "Đã đóng"}</p>
                      <Link to={`/student/exams/${encodeURIComponent(exam.examId)}`}>Xem bài thi</Link>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
