import { useLocation, Outlet } from "react-router-dom";
import { ShieldCheck, CircleUserRound, ChevronRight } from "lucide-react";
import Sidebar from "../components/Sidebar";
import { useAuth } from "../context/useAuth";
import "../styles/AdminDashboard.css";
import "../styles/AdminModern.css";

const pageTitles = [
  ["/admin/users", "Quản lý người dùng"],
  ["/admin/students", "Quản lý sinh viên"],
  ["/admin/teachers", "Quản lý giảng viên"],
  ["/admin/subjects", "Quản lý môn học"],
  ["/admin/classes", "Quản lý lớp học"],
  ["/admin/logs", "Nhật ký hoạt động"],
  ["/admin", "Tổng quan"],
];

export default function AdminLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const pageTitle = pageTitles.find(([path]) =>
    path === "/admin" ? location.pathname === path : location.pathname.startsWith(path)
  )?.[1] || "Quản trị hệ thống";
  const initial = (user?.fullName || user?.email || "A").trim().charAt(0).toUpperCase();

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-context">
            <div className="admin-workspace-label">
              <span className="admin-workspace-mark"><ShieldCheck size={15} /></span>
              <span>AZOTA <b>/</b> Quản trị hệ thống</span>
            </div>
            <div className="admin-breadcrumb">
              <span>Workspace</span><ChevronRight size={14} /><strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="topbar-user">
            <div className="topbar-user-copy">
              <strong>{user?.fullName || "Quản trị viên"}</strong>
              <span>Administrator</span>
            </div>
            <span className="topbar-user-avatar" aria-hidden="true">{initial}</span>
            <CircleUserRound className="topbar-user-fallback" size={18} />
          </div>
        </header>
        <main className="admin-content">
          <Outlet />
        </main>
        <footer className="admin-footer">
          <span>© {new Date().getFullYear()} Azota</span>
          <span>Hệ thống quản lý học tập</span>
        </footer>
      </div>
    </div>
  );
}
