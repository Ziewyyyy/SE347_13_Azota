import { useAuth } from "../context/AuthContext";
import "../styles/ProfilePage.css";

const roleNames = { ADMIN: "Quản trị viên", TEACHER: "Giảng viên", STUDENT: "Sinh viên" };

export default function ProfilePage() {
  const { user } = useAuth();
  const code = user?.role === "STUDENT" ? user.studentCode : user?.teacherCode;

  return (
    <div className="profile-page">
      <h1>Hồ sơ cá nhân</h1>
      <p className="profile-intro">Thông tin tài khoản được lấy từ hệ thống.</p>
      <div className="profile-summary">
        {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : <span aria-hidden="true">{user?.fullName?.charAt(0) || "?"}</span>}
        <div><h2>{user?.fullName}</h2><p>{roleNames[user?.role] || user?.role}</p></div>
      </div>
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{user?.email}</dd></div>
        <div><dt>Vai trò</dt><dd>{roleNames[user?.role] || user?.role}</dd></div>
        {code && <div><dt>Mã số</dt><dd>{code}</dd></div>}
        {user?.status && <div><dt>Trạng thái</dt><dd>{user.status === "ACTIVE" ? "Đang hoạt động" : user.status}</dd></div>}
      </dl>
    </div>
  );
}
