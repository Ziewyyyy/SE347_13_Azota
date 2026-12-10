import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import LogoutModal from "./LogoutModal";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Presentation,
  BookOpen,
  School,
  ScrollText,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/useAuth";

const menuItems = [
  { label: "Tổng quan", icon: LayoutDashboard, path: "/admin" },
  { label: "Người dùng", icon: Users, path: "/admin/users" },
  { label: "Sinh viên", icon: GraduationCap, path: "/admin/students" },
  { label: "Giảng viên", icon: Presentation, path: "/admin/teachers" },
  { label: "Môn học", icon: BookOpen, path: "/admin/subjects" },
  { label: "Lớp học", icon: School, path: "/admin/classes" },
  { label: "Nhật ký hoạt động", icon: ScrollText, path: "/admin/logs" },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, user } = useAuth();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const initial = (user?.fullName || user?.email || "A").trim().charAt(0).toUpperCase();

  const isActive = (path) => path === "/admin"
    ? location.pathname === path
    : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
      setShowLogoutModal(false);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="mobile-menu-button"
        onClick={() => setIsOpen((value) => !value)}
        aria-label={isOpen ? "Đóng menu" : "Mở menu"}
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={21} /> : <Menu size={21} />}
      </button>

      {isOpen && <button type="button" className="sidebar-overlay" aria-label="Đóng menu" onClick={() => setIsOpen(false)} />}

      <aside className={`admin-sidebar ${isOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <span className="sidebar-brand-icon"><GraduationCap size={23} /></span>
          <span>azota<span className="sidebar-brand-period">.</span></span>
        </div>
        <div className="sidebar-workspace">
          <span className="sidebar-workspace-icon"><ShieldCheck size={15} /></span>
          <span><strong>ADMIN CONSOLE</strong><small>Workspace</small></span>
        </div>
        <div className="sidebar-menu-label">QUẢN TRỊ</div>
        <nav className="sidebar-menu" aria-label="Điều hướng quản trị">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <button
                type="button"
                key={item.path}
                className={`sidebar-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  navigate(item.path);
                  setIsOpen(false);
                }}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {active && <span className="sidebar-active-indicator" />}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user-card">
            <span className="sidebar-user-avatar">{initial}</span>
            <span className="sidebar-user-copy"><strong>{user?.fullName || "Quản trị viên"}</strong><small>Quản trị viên</small></span>
          </div>
          <button
            type="button"
            className="sidebar-logout"
            onClick={() => setShowLogoutModal(true)}
            disabled={loggingOut}
          >
            <LogOut size={18} />
            <span>{loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}</span>
          </button>
        </div>
      </aside>
      <LogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
        loading={loggingOut}
      />
    </>
  );
}
