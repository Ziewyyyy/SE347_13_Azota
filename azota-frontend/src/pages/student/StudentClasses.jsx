import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, Users } from "lucide-react";
import {
  getStudentClassErrorMessage,
  joinStudentClass,
  listStudentClasses,
} from "../../services/studentClassService";
import "../../styles/StudentClasses.css";

export default function StudentClasses() {
  const location = useLocation();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [joinMessage, setJoinMessage] = useState("");

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setClasses(await listStudentClasses());
    } catch (error) {
      setLoadError(getStudentClassErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listStudentClasses()
      .then((result) => { if (active) setClasses(result); })
      .catch((error) => { if (active) setLoadError(getStudentClassErrorMessage(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleJoin = async (event) => {
    event.preventDefault();
    const code = inviteCode.trim();
    setJoinError("");
    setJoinMessage("");
    if (code.length < 4) {
      setJoinError("Mã tham gia lớp phải có ít nhất 4 ký tự.");
      return;
    }

    setJoining(true);
    try {
      const joined = await joinStudentClass(code);
      setInviteCode("");
      setJoinMessage(`Đã tham gia lớp ${joined.className}.`);
      await loadClasses();
    } catch (error) {
      setJoinError(getStudentClassErrorMessage(error));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="student-classes-page">
      <div className="student-classes-heading">
        <div>
          <h1>Lớp học của tôi</h1>
          <p>Các lớp bạn đang tham gia được lấy từ hệ thống.</p>
        </div>
        <button type="button" className="student-classes-refresh" onClick={loadClasses} disabled={loading || joining}>Làm mới</button>
      </div>
      {location.state?.classMessage && <p className="student-classes-success" role="status">{location.state.classMessage}</p>}

      <form className="student-join-form" onSubmit={handleJoin}>
        <h2>Tham gia lớp học</h2>
        <label htmlFor="student-invite-code">Mã tham gia</label>
        <div className="student-join-controls">
          <input id="student-invite-code" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="off" placeholder="Nhập mã do giảng viên cung cấp" disabled={joining} required />
          <button type="submit" disabled={joining || loading}>{joining ? "Đang tham gia..." : "Tham gia"}</button>
        </div>
        {joinError && <p className="student-classes-error" role="alert">{joinError}</p>}
        {joinMessage && <p className="student-classes-success" role="status">{joinMessage}</p>}
      </form>

      <section className="student-classes-list" aria-label="Danh sách lớp học">
        <h2>Danh sách lớp</h2>
        {loading && <p role="status">Đang tải lớp học...</p>}
        {loadError && <p className="student-classes-error" role="alert">{loadError}</p>}
        {!loading && !loadError && classes.length === 0 && <p>Bạn chưa tham gia lớp học nào. Nhập mã ở trên để bắt đầu.</p>}
        {!loading && !loadError && classes.length > 0 && (
          <div className="student-class-grid">
            {classes.map((item) => (
              <article className="student-class-card" key={item.classId}>
                <div className="student-class-card-icon"><BookOpen size={22} aria-hidden="true" /></div>
                <div>
                  <p className="student-class-code">{item.classCode}</p>
                  <h3>{item.className}</h3>
                  <p>{item.subjectName}</p>
                </div>
                <div className="student-class-card-meta">
                  <span>Giảng viên: {item.teacherName}</span>
                  <span><Users size={16} aria-hidden="true" /> {item.studentCount} sinh viên</span>
                </div>
                <Link to={`/student/classes/${encodeURIComponent(item.classId)}`}>Xem chi tiết lớp</Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
