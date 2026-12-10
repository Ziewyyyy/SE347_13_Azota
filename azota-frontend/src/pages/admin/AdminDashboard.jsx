import { useEffect, useState } from 'react';
import { GraduationCap, Presentation, School, BookOpen, BookOpenCheck } from 'lucide-react';
import StatCard from '../../components/StatCard';
import { listUsers, listClasses, adminRequest } from '../../services/adminApi';
export default function AdminDashboard() {
    const [stats, setStats] = useState(null);
    useEffect(() => { let active = true; Promise.allSettled([listUsers({ role: 'STUDENT', limit: 1 }), listUsers({ role: 'TEACHER', limit: 1 }), listClasses(), adminRequest('get', '/subjects')]).then(r => { if (active) setStats(r.map((x, i) => x.status === 'fulfilled' ? (i === 2 ? x.value.totalClass : x.value.total) : null)); }); return () => { active = false; }; }, []);
    const cards = [['Sinh viên', GraduationCap], ['Giảng viên', Presentation], ['Lớp học', School], ['Môn học', BookOpen], ['Tổng số bài thi', BookOpenCheck]];
    return <div className="dashboard-page"><div className="admin-hero"><span>TỔNG QUAN HỆ THỐNG</span><h1 className="dashboard-title">Dashboard quản trị</h1><p>Theo dõi người dùng, lớp học và môn học trên Azota.</p></div><h2 className="admin-section-title">Thống kê hiện tại</h2><div className="stats-grid">{cards.map(([title, icon], i) => <StatCard key={title} title={title} icon={icon} wide={i === 4} value={i === 4 ? 'Chưa hỗ trợ' : !stats ? 'Đang tải' : typeof stats[i] === 'number' ? stats[i].toLocaleString('vi-VN') : 'Không tải được'} />)}</div><p className="admin-note">Thống kê bài thi chưa có API tổng hợp.</p></div>;
}
