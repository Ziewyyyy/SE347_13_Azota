import { ClipboardList } from "lucide-react";
export default function ActivityLogs() { return <div className="um-page"><div className="um-heading"><h1>Nhật ký hoạt động</h1></div><div className="um-panel admin-empty"><ClipboardList size={42} strokeWidth={1.5} /><h2>Chưa hỗ trợ nhật ký</h2><p>Backend chưa cung cấp API audit log. Không có nhật ký hệ thống để hiển thị.</p></div></div>; }
