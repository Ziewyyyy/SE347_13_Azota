import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getStudentAssignmentErrorMessage, listStudentAssignments } from "../../services/studentAssignmentService";
import "../../styles/StudentAssignments.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";
const statusNames = { SUBMITTED: "Đã nộp", LATE: "Nộp muộn", GRADED: "Đã chấm" };

export default function StudentAssignments() {
  const [data, setData] = useState(null);
  const [selectedClass, setSelectedClass] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listStudentAssignments()
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(getStudentAssignmentErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const assignments = data?.assignments.filter((item) => !selectedClass || item.classId === selectedClass) || [];

  return (
    <div className="student-assignments-page">
      <h1>Bài tập của tôi</h1>
      <p className="student-assignment-intro">Xem bài tập và trạng thái bài nộp từ các lớp bạn đang tham gia.</p>
      {loading && <p role="status">Đang tải bài tập...</p>}
      {error && <p className="student-assignment-error" role="alert">{error}</p>}
      {!loading && data && (
        <>
          {data.classes.length === 0 ? (
            <p>Bạn chưa tham gia lớp nào. <Link to="/student/classes">Xem lớp học</Link></p>
          ) : (
            <>
              <label className="student-assignment-filter" htmlFor="student-assignment-class">
                Lớp học
                <select id="student-assignment-class" value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}>
                  <option value="">Tất cả lớp</option>
                  {data.classes.map((classRoom) => <option key={classRoom.classId} value={classRoom.classId}>{classRoom.className}</option>)}
                </select>
              </label>
              {assignments.length === 0 ? (
                <p>Chưa có bài tập trong lớp đã chọn.</p>
              ) : (
                <div className="student-assignment-list">
                  {assignments.map((item) => (
                    <article className="student-assignment-card" key={item.assignmentId}>
                      <div className="student-assignment-card-head">
                        <div><span className="student-assignment-class-name">{item.className}</span><h2>{item.title}</h2></div>
                        <span className="student-assignment-status">{statusNames[item.submissionStatus] || "Chưa nộp"}</span>
                      </div>
                      <p>Hạn nộp: {formatDate(item.deadline)} · Điểm tối đa: {item.maxScore}</p>
                      {item.submissionStatus === "GRADED" && <p>Điểm: {item.score ?? "Chưa có"}/{item.maxScore}</p>}
                      <Link to={`/student/assignments/${encodeURIComponent(item.assignmentId)}`}>Xem chi tiết</Link>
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
