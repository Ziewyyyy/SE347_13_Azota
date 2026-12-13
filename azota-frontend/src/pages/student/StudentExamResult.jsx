import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentExamErrorMessage, getStudentExamResult } from "../../services/studentExamService";
import "../../styles/StudentExams.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";

export default function StudentExamResult() {
  const { examId } = useParams();
  return <ExamResultContent key={examId} examId={examId} />;
}

function ExamResultContent({ examId }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getStudentExamResult(examId)
      .then((value) => { if (active) setResult(value); })
      .catch((requestError) => { if (active) setError(getStudentExamErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [examId]);

  return (
    <div className="student-exams-page">
      <Link className="student-exam-back" to="/student/results">← Kết quả học tập</Link>
      {loading && <p role="status">Đang tải kết quả...</p>}
      {error && <p className="student-exam-error" role="alert">{error}</p>}
      {!loading && result && (
        <>
          <section className="student-exam-card">
            <h1>{result.examTitle}</h1>
            <p>Trạng thái: {result.status}</p>
            <p>Nộp lúc: {formatDate(result.submittedAt)}</p>
            {result.canViewResult ? <p className="student-exam-score">Điểm: {result.score ?? "Chưa chấm"}/{result.totalScore}</p> : <p className="student-exam-notice">{result.message || "Kết quả chưa được công bố."}</p>}
          </section>
          {result.canViewResult && Array.isArray(result.questions) && result.questions.map((question, index) => (
            <section className="student-exam-card" key={question.questionId}>
              <h2>Câu {index + 1}: {question.content}</h2>
              {question.type === "ESSAY" ? <p className="student-exam-description">Bài làm: {question.essayAnswer || "Chưa trả lời"}</p> : (
                <div className="student-exam-options">
                  {question.options?.map((option) => (
                    <p key={option.optionId}>{question.selectedOptions?.includes(option.optionId) ? "✓ " : ""}{option.content}{option.isCorrect ? " — Đáp án đúng" : ""}</p>
                  ))}
                </div>
              )}
              <p>Điểm câu: {question.earnedScore ?? "Chưa chấm"}/{question.score}</p>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
