import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getStudentClass, getStudentClassErrorMessage, leaveStudentClass } from "../../services/studentClassService";
import "../../styles/StudentClasses.css";

export default function StudentClassDetail() {
  const { classId } = useParams();
  return <ClassDetailContent key={classId} classId={classId} />;
}

function ClassDetailContent({ classId }) {
  const navigate = useNavigate();
  const [classRoom, setClassRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState("");

  useEffect(() => {
    let active = true;
    getStudentClass(classId)
      .then((result) => { if (active) setClassRoom(result); })
      .catch((requestError) => { if (active) setError(getStudentClassErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [classId]);

  const handleLeave = async () => {
    if (!window.confirm("Bạn muốn rời lớp học này?")) return;
    setLeaving(true);
    setLeaveError("");
    try {
      const message = await leaveStudentClass(classId);
      navigate("/student/classes", { replace: true, state: { classMessage: message } });
    } catch (requestError) {
      setLeaveError(getStudentClassErrorMessage(requestError));
      setLeaving(false);
    }
  };

  return (
    <div className="student-classes-page">
      <Link className="student-class-back" to="/student/classes">← Lớp học của tôi</Link>
      {loading && <p role="status">Đang tải thông tin lớp...</p>}
      {error && <p className="student-classes-error" role="alert">{error}</p>}
      {!loading && classRoom && (
        <>
          <div className="student-classes-heading">
            <div>
              <p className="student-class-code">{classRoom.classCode}</p>
              <h1>{classRoom.className}</h1>
              <p>{classRoom.subjectName}</p>
            </div>
          </div>
          <section className="student-class-detail-card">
            <h2>Thông tin lớp học</h2>
            <dl>
              <div><dt>Giảng viên</dt><dd>{classRoom.teacherName}</dd></div>
              <div><dt>Môn học</dt><dd>{classRoom.subjectName} ({classRoom.subjectCode})</dd></div>
              <div><dt>Học kỳ</dt><dd>{classRoom.semester || "Chưa cập nhật"}</dd></div>
              <div><dt>Năm học</dt><dd>{classRoom.academicYear || "Chưa cập nhật"}</dd></div>
              <div><dt>Số sinh viên</dt><dd>{classRoom.studentCount}</dd></div>
              <div><dt>Trạng thái</dt><dd>{classRoom.status === "ACTIVE" ? "Đang hoạt động" : classRoom.status === "CLOSED" ? "Đã đóng" : "Đã lưu trữ"}</dd></div>
            </dl>
          </section>
          <div className="student-class-leave">
            <p>Rời lớp sẽ chấm dứt quyền truy cập lớp và bài tập khi bạn không còn là thành viên hoạt động.</p>
            <button type="button" onClick={handleLeave} disabled={leaving}>{leaving ? "Đang rời lớp..." : "Rời lớp"}</button>
            {leaveError && <p className="student-classes-error" role="alert">{leaveError}</p>}
          </div>
        </>
      )}
    </div>
  );
}
