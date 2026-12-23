import { useEffect, useState } from 'react';
import { GraduationCap, Presentation, School, BookOpen, BookOpenCheck } from 'lucide-react';
import StatCard from '../../components/StatCard';
import { adminRequest } from '../../services/adminApi';
const cards = [['Sinh viên', GraduationCap, 'totalStudents'], ['Giảng viên', Presentation, 'totalTeachers'], ['Lớp học', School, 'totalClasses'], ['Môn học', BookOpen, 'totalSubjects'], ['Tổng số bài thi', BookOpenCheck, 'totalExams']];
export default function AdminDashboard() {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    adminRequest('get', '/admin/dashboard').then(({ data }) => {
      if (!data) throw new Error('Dữ liệu thống kê không hợp lệ.');
      if (active) setState({ data, error: '', loading: false });
    }).catch(err => { if (active) setState({ data: null, error: err.message, loading: false }); });
    return () => { active = false; };
  }, [revision]);
  return <div className="dashboard-page"><div className="admin-hero"><span>TỔNG QUAN HỆ THỐNG</span><h1 className="dashboard-title">Dashboard quản trị</h1><p>Theo dõi người dùng, lớp học, môn học và bài thi trên Azota.</p></div><h2 className="admin-section-title">Thống kê hiện tại</h2>
    {state.error && <p role="alert">{state.error} <button onClick={() => { setState({ data: null, error: '', loading: true }); setRevision(v => v + 1); }}>Thử lại</button></p>}
    <div className="stats-grid">{cards.map(([title, icon, field], i) => <StatCard key={field} title={title} icon={icon} wide={i === 4} value={state.loading ? 'Đang tải' : typeof state.data?.[field] === 'number' ? state.data[field].toLocaleString('vi-VN') : '—'} />)}</div>
  </div>;
}
