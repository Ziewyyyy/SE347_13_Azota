import { useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { changePasswordApi, getAuthErrorMessage } from "../services/authService";
import "../styles/ProfilePage.css";

const roleNames = { ADMIN: "Quản trị viên", TEACHER: "Giảng viên", STUDENT: "Sinh viên" };

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [avatar, setAvatar] = useState(null);
  const avatarInputRef = useRef(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [passwords, setPasswords] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const code = user?.role === "STUDENT" ? user.studentCode : user?.teacherCode;

  const saveProfile = async (event) => {
    event.preventDefault();
    const name = fullName.trim();
    setProfileError("");
    setProfileMessage("");
    if (name.length < 2) {
      setProfileError("Họ và tên phải có ít nhất 2 ký tự.");
      return;
    }
    if (avatar && (!avatar.type.startsWith("image/") || avatar.size > 5 * 1024 * 1024)) {
      setProfileError("Ảnh đại diện phải là ảnh và không quá 5 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("fullName", name);
    if (avatar) formData.append("avatar", avatar);
    setProfileBusy(true);
    try {
      await updateProfile(formData);
      setFullName(name);
      setAvatar(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      setProfileMessage("Đã cập nhật hồ sơ.");
    } catch (error) {
      setProfileError(getAuthErrorMessage(error));
    } finally {
      setProfileBusy(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");
    if (!passwords.oldPassword) {
      setPasswordError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (passwords.newPassword.length < 8) {
      setPasswordError("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setPasswordBusy(true);
    try {
      await changePasswordApi({ oldPassword: passwords.oldPassword, newPassword: passwords.newPassword });
      setPasswords({ oldPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordMessage("Đã đổi mật khẩu.");
    } catch (error) {
      setPasswordError(getAuthErrorMessage(error));
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="profile-page">
      <h1>Hồ sơ cá nhân</h1>
      <p className="profile-intro">Thông tin tài khoản được lấy từ hệ thống.</p>
      <div className="profile-summary">
        {user?.avatarUrl ? <img src={user.avatarUrl} alt="Ảnh đại diện" /> : <span aria-hidden="true">{user?.fullName?.charAt(0) || "?"}</span>}
        <div><h2>{user?.fullName}</h2><p>{roleNames[user?.role] || user?.role}</p></div>
      </div>
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{user?.email}</dd></div>
        <div><dt>Vai trò</dt><dd>{roleNames[user?.role] || user?.role}</dd></div>
        {code && <div><dt>Mã số</dt><dd>{code}</dd></div>}
        {user?.status && <div><dt>Trạng thái</dt><dd>{user.status === "ACTIVE" ? "Đang hoạt động" : user.status}</dd></div>}
      </dl>

      <form className="profile-form" onSubmit={saveProfile}>
        <h2>Cập nhật hồ sơ</h2>
        <label htmlFor="profile-full-name">Họ và tên</label>
        <input id="profile-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" minLength={2} required disabled={profileBusy} />
        <label htmlFor="profile-avatar">Ảnh đại diện</label>
        <input id="profile-avatar" ref={avatarInputRef} type="file" accept="image/*" onChange={(event) => setAvatar(event.target.files?.[0] || null)} disabled={profileBusy} />
        <p className="profile-hint">Ảnh tối đa 5 MB. Để trống nếu chỉ sửa tên.</p>
        {profileError && <p className="profile-error" role="alert">{profileError}</p>}
        {profileMessage && <p className="profile-success" role="status">{profileMessage}</p>}
        <button type="submit" disabled={profileBusy}>{profileBusy ? "Đang lưu..." : "Lưu hồ sơ"}</button>
      </form>

      <form className="profile-form" onSubmit={savePassword}>
        <h2>Đổi mật khẩu</h2>
        <label htmlFor="profile-old-password">Mật khẩu hiện tại</label>
        <input id="profile-old-password" type="password" autoComplete="current-password" value={passwords.oldPassword} onChange={(event) => setPasswords((current) => ({ ...current, oldPassword: event.target.value }))} required disabled={passwordBusy} />
        <label htmlFor="profile-new-password">Mật khẩu mới</label>
        <input id="profile-new-password" type="password" autoComplete="new-password" value={passwords.newPassword} onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))} minLength={8} required disabled={passwordBusy} />
        <label htmlFor="profile-confirm-password">Xác nhận mật khẩu mới</label>
        <input id="profile-confirm-password" type="password" autoComplete="new-password" value={passwords.confirmPassword} onChange={(event) => setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))} required disabled={passwordBusy} />
        {passwordError && <p className="profile-error" role="alert">{passwordError}</p>}
        {passwordMessage && <p className="profile-success" role="status">{passwordMessage}</p>}
        <button type="submit" disabled={passwordBusy}>{passwordBusy ? "Đang đổi..." : "Đổi mật khẩu"}</button>
      </form>
    </div>
  );
}
