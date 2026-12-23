import { useEffect, useState } from 'react';
import { adminRequest } from '../../services/adminApi';
import '../../styles/ActivityLogs.css';

const limit = 20;
export default function ActivityLogs() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true, rows: [], error: '' });
  const loadPage = (nextPage) => {
    setState({ loading: true, rows: [], error: '' });
    setPage(nextPage);
    setRevision(v => v + 1);
  };
  useEffect(() => {
    let active = true;
    adminRequest('get', '/admin/audit-logs', undefined, { page, limit })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('Dữ liệu nhật ký không hợp lệ.');
        if (active) setState({ loading: false, rows: data, error: '' });
      })
      .catch(err => { if (active) setState({ loading: false, rows: [], error: err.message }); });
    return () => { active = false; };
  }, [page, revision]);
  return <div className="al-page">
    <div className="al-heading"><h1>Nhật ký hoạt động</h1><p>Lịch sử thao tác quản trị tài khoản được ghi nhận trên hệ thống.</p></div>
    <div className="al-panel">
      <button className="al-clear" onClick={() => loadPage(page)}>Làm mới</button>
      {state.loading && <p role="status">Đang tải nhật ký…</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {!state.loading && !state.error && <>
        <div className="al-scroll"><table className="al-table"><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Loại đối tượng</th><th>ID đối tượng</th></tr></thead><tbody>
          {state.rows.map(row => <tr key={row.auditLogId}><td>{new Date(row.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td><td>{row.actorName || row.actorId}</td><td>{row.action}</td><td>{row.entityType}</td><td>{row.entityId}</td></tr>)}
        </tbody></table></div>
        {!state.rows.length && <p>Không có nhật ký ở trang này.</p>}
      </>}
      <div className="al-filters"><button className="al-clear" disabled={page === 1 || state.loading} onClick={() => loadPage(page - 1)}>Trang trước</button><span>Trang {page}</span><button className="al-clear" disabled={state.loading || state.rows.length < limit} onClick={() => loadPage(page + 1)}>Trang sau</button></div>
    </div>
  </div>;
}
