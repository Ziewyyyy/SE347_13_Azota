import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentClass, getStudentClassErrorMessage } from "../../services/studentClassService";
import "../../styles/StudentClasses.css";

export default function StudentClassDetail() {
  const { classId } = useParams();
  return <ClassDetailContent key={classId} classId={classId} />;
}

function ClassDetailContent({ classId }) {
  const [classRoom, setClassRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getStudentClass(classId)
      .then((result) => { if (active) setClassRoom(result); })
      .catch((requestError) => { if (active) setError(getStudentClassErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [classId]);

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
        </>
      )}
    </div>
  );
}
