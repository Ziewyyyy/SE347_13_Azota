import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getAuthErrorMessage, sendRegisterOtpApi } from "../services/authService";
import "../styles/LoginPage.css";
import "../styles/RegisterPage.css";

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({
    email: "", fullName: "", role: "STUDENT", code: "", password: "", confirmPassword: "", otp: "",
  });
  const [otpEmail, setOtpEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === "email") setOtpEmail("");
    setError("");
  };

  const sendOtp = async () => {
    const email = form.email.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Vui lòng nhập email hợp lệ trước khi nhận mã.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendRegisterOtpApi(email);
      setOtpEmail(email);
      setMessage("Mã xác thực đã được gửi. Mã có hiệu lực trong 5 phút.");
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (form.password.length < 8) {
      setError("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    if (otpEmail !== form.email.trim() || !/^\d{6}$/.test(form.otp.trim())) {
      setError("Vui lòng nhận và nhập mã xác thực gồm 6 chữ số.");
      return;
    }

    setBusy(true);
    try {
      await register({
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        role: form.role,
        code: form.code.trim() || undefined,
        password: form.password,
        otp: form.otp.trim(),
      });
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container register-container">
        <div className="login-left">
          <div className="brand">□ Azota</div>
          <div className="intro">
            <BookOpen size={36} />
            <h2>Học tập và thi trực tuyến</h2>
            <p>Tạo tài khoản để tham gia lớp học và quản lý việc học của bạn.</p>
          </div>
          <div className="copyright">© 2026 Azota Learning</div>
        </div>
        <div className="login-right register-right">
          <form className="login-form register-form" onSubmit={submit}>
            <h1>Đăng ký tài khoản</h1>
            <p className="subtitle">Dành cho sinh viên và giảng viên.</p>

            <div className="register-grid">
              <label className="register-field">Họ và tên
                <input required minLength={2} autoComplete="name" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} />
              </label>
              <label className="register-field">Vai trò
                <select value={form.role} onChange={(e) => update("role", e.target.value)}>
                  <option value="STUDENT">Sinh viên</option>
                  <option value="TEACHER">Giảng viên</option>
                </select>
              </label>
            </div>
            <label className="register-field">Email
              <input required type="email" autoComplete="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
            </label>
            <label className="register-field">Mã số {form.role === "STUDENT" ? "sinh viên" : "giảng viên"} (không bắt buộc)
              <input value={form.code} onChange={(e) => update("code", e.target.value)} />
            </label>
            <div className="register-grid">
              <label className="register-field">Mật khẩu
                <input required minLength={8} type="password" autoComplete="new-password" value={form.password} onChange={(e) => update("password", e.target.value)} />
              </label>
              <label className="register-field">Xác nhận mật khẩu
                <input required type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} />
              </label>
            </div>
            <div className="register-otp">
              <label className="register-field">Mã xác thực email
                <input required inputMode="numeric" maxLength={6} pattern="[0-9]{6}" value={form.otp} onChange={(e) => update("otp", e.target.value)} />
              </label>
              <button type="button" className="register-otp-button" disabled={busy} onClick={sendOtp}>
                {otpEmail ? "Gửi lại mã" : "Nhận mã"}
              </button>
            </div>
            {message && <p className="register-success" role="status">{message}</p>}
            {import.meta.env.DEV && otpEmail && <p className="register-hint">Nếu chưa cấu hình email, xem mã trong log backend.</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <button type="submit" className="login-button" disabled={busy}>
              {busy ? "Đang xử lý..." : "Tạo tài khoản"}
            </button>
            <p className="register-footer">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
          </form>
        </div>
      </div>
    </div>
  );
}
