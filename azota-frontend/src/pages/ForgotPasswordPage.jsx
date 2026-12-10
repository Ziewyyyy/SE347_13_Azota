import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen } from "lucide-react";
import {
  getAuthErrorMessage,
  resetPasswordApi,
  sendPasswordResetOtpApi,
} from "../services/authService";
import "../styles/LoginPage.css";
import "../styles/ForgotPasswordPage.css";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [otpSentTo, setOtpSentTo] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const sendOtp = async (event) => {
    event?.preventDefault();
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Vui lòng nhập email hợp lệ.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendPasswordResetOtpApi(trimmedEmail);
      setOtpSentTo(trimmedEmail);
      setOtp("");
      setMessage("Mã xác thực đã được gửi. Mã có hiệu lực trong 5 phút.");
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Vui lòng nhập mã xác thực gồm 6 chữ số.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setBusy(true);
    try {
      await resetPasswordApi({ email: otpSentTo, otp, newPassword });
      navigate("/login", { replace: true, state: { passwordReset: true } });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container forgot-container">
        <div className="login-left">
          <div className="brand">□ Azota</div>
          <div className="intro">
            <BookOpen size={36} />
            <h2>Học tập và thi trực tuyến</h2>
            <p>Khôi phục quyền truy cập tài khoản bằng email của bạn.</p>
          </div>
          <div className="copyright">© 2026 Azota Learning</div>
        </div>
        <div className="login-right">
          <form className="login-form" onSubmit={otpSentTo ? resetPassword : sendOtp}>
            <h1>Quên mật khẩu</h1>
            <p className="subtitle">
              {otpSentTo
                ? "Nhập mã xác thực và mật khẩu mới của bạn."
                : "Nhập email đã đăng ký để nhận mã xác thực."}
            </p>

            <div className="form-group">
              <label htmlFor="reset-email">Email</label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                readOnly={Boolean(otpSentTo)}
                onChange={(event) => { setEmail(event.target.value); setError(""); }}
              />
            </div>

            {otpSentTo && (
              <>
                <button
                  type="button"
                  className="forgot-text-button"
                  disabled={busy}
                  onClick={() => {
                    setOtpSentTo("");
                    setOtp("");
                    setNewPassword("");
                    setConfirmPassword("");
                    setMessage("");
                    setError("");
                  }}
                >
                  Dùng email khác
                </button>
                <div className="form-group">
                  <label htmlFor="reset-otp">Mã xác thực</label>
                  <input
                    id="reset-otp"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={otp}
                    onChange={(event) => { setOtp(event.target.value); setError(""); }}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="reset-password">Mật khẩu mới</label>
                  <input
                    id="reset-password"
                    required
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => { setNewPassword(event.target.value); setError(""); }}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="reset-confirm">Xác nhận mật khẩu mới</label>
                  <input
                    id="reset-confirm"
                    required
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => { setConfirmPassword(event.target.value); setError(""); }}
                  />
                </div>
              </>
            )}

            {message && <p className="forgot-success" role="status">{message}</p>}
            {import.meta.env.DEV && otpSentTo && <p className="forgot-hint">Nếu chưa cấu hình email, xem mã trong log backend.</p>}
            {error && <p className="error-message" role="alert">{error}</p>}

            <button className="login-button" type="submit" disabled={busy}>
              {busy ? "Đang xử lý..." : otpSentTo ? "Đặt lại mật khẩu" : "Gửi mã xác thực"}
            </button>
            {otpSentTo && (
              <button type="button" className="forgot-resend" disabled={busy} onClick={sendOtp}>
                Gửi lại mã xác thực
              </button>
            )}
            <p className="forgot-footer"><Link to="/login">Quay lại đăng nhập</Link></p>
          </form>
        </div>
      </div>
    </div>
  );
}
