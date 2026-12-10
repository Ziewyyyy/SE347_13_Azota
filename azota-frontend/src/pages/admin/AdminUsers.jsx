import { useEffect, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { listUsers, setUserStatus } from '../../services/adminApi';
import '../../styles/UserManagement.css';
const labels = { ADMIN: 'Admin', STUDENT: 'Sinh viên', TEACHER: 'Giảng viên', ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa', DISABLED: 'Vô hiệu hóa' };
export default function AdminUsers({ fixedRole, title }) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    listUsers({ page, limit: 20, search: search.trim() || undefined, role: fixedRole || role || undefined, status: status || undefined }).then(r => {
      if (!Array.isArray(r.users)) throw new Error('Danh sách tài khoản không hợp lệ');
      if (active) setResult(r);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [page, search, role, status, fixedRole, revision]);
  function reset() { setResult(null); setError(''); setPage(1); }
  async function change(row) {
    const next = row.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    if (!window.confirm(`${labels[next]}: ${row.email}?`)) return;
    setBusy(true); setError('');
    try { await setUserStatus(row.userId, next); setResult(null); refresh(n => n + 1); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <div className="um-page"><div className="um-heading"><h1>{title}</h1><span>{result?.total ?? '—'} tài khoản</span></div>
    <div className="um-panel"><p className="admin-note">Chưa có API tạo/sửa tài khoản và hồ sơ. Chỉ hỗ trợ xem và đổi trạng thái.</p>
      <div className="um-search-box"><input aria-label="Tìm kiếm" placeholder="Tên, email, mã số" value={search} onChange={e => { reset(); setSearch(e.target.value); }} /></div>
      <div className="um-filters">{!fixedRole && <div><label>Vai trò</label><select value={role} onChange={e => { reset(); setRole(e.target.value); }}><option value="">Tất cả</option>{['ADMIN', 'TEACHER', 'STUDENT'].map(x => <option key={x} value={x}>{labels[x]}</option>)}</select></div>}
        <div><label>Trạng thái</label><select value={status} onChange={e => { reset(); setStatus(e.target.value); }}><option value="">Tất cả</option>{['ACTIVE', 'LOCKED', 'DISABLED'].map(x => <option key={x} value={x}>{labels[x]}</option>)}</select></div></div>
      {error && <p role="alert">{error} <button onClick={() => { setError(''); refresh(n => n + 1); }}>Thử lại</button></p>}
      {!result && !error && <p className="admin-state" role="status">Đang tải...</p>}{result && <><div style={{ overflowX: 'auto' }}><table className="um-table"><thead><tr>{['Mã số', 'Họ tên', 'Email', 'Vai trò', 'Trạng thái', 'Thao tác'].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{result.users.map(row => <tr key={row.userId}><td>{row.studentCode || row.teacherCode || '—'}</td><td><span className="admin-person"><span className="admin-avatar" aria-hidden="true">{(row.fullName || row.email || '?').trim().charAt(0).toUpperCase()}</span>{row.fullName}</span></td><td>{row.email}</td><td>{labels[row.role] || row.role}</td><td><span className={`admin-status ${row.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{labels[row.status] || row.status}</span></td><td><button disabled={busy || row.userId === user?.userId || row.role === 'ADMIN'} onClick={() => change(row)}>{row.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}</button></td></tr>)}</tbody></table></div>{!result.users.length && <p className="admin-state">Không có tài khoản phù hợp.</p>}<div className="admin-pagination"><button disabled={page <= 1 || busy} onClick={() => { setResult(null); setPage(p => p - 1); }}>Trước</button> Trang {page}/{Math.max(1, result.totalPages)} <button disabled={page >= result.totalPages || busy} onClick={() => { setResult(null); setPage(p => p + 1); }}>Sau</button></div></>}
    </div></div>;
}
