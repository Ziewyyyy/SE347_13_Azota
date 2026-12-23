import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { listTeacherClasses } from '../../services/teacherQuestionExamService';
import * as insights from '../../services/teacherInsightsService';
import '../../styles/TeacherInsights.css';

const dateTime = (value) => value
  ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' })
  : '—';

export default function TeacherNotifications() {
  const [data, setData] = useState({ notifications: [], unreadCount: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [busyId, setBusyId] = useState('');
  const [markAllBusy, setMarkAllBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = useCallback(() => {
    setLoading(true);
    setError('');
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    insights.getMyNotifications()
      .then((result) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(insights.errorText(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  const rows = useMemo(() => data.notifications.filter((item) => filter === 'UNREAD' ? !item.isRead : true), [data.notifications, filter]);

  const markRead = async (item) => {
    if (item.isRead || busyId) return;
    setBusyId(item.notificationId);
    setError('');
    try {
      await insights.markNotificationAsRead(item.notificationId);
      setData((current) => ({
        ...current,
        unreadCount: Math.max(0, Number(current.unreadCount || 0) - 1),
        notifications: current.notifications.map((row) => row.notificationId === item.notificationId
          ? { ...row, isRead: true, readAt: new Date().toISOString() }
          : row),
      }));
    } catch (err) {
      setError(insights.errorText(err));
    } finally {
      setBusyId('');
    }
  };

  const markAllRead = async () => {
    if (!data.unreadCount || markAllBusy) return;
    setMarkAllBusy(true);
    setError('');
    try {
      await insights.markAllNotificationsAsRead();
      const readAt = new Date().toISOString();
      setData((current) => ({
        ...current,
        unreadCount: 0,
        notifications: current.notifications.map((row) => ({ ...row, isRead: true, readAt: row.readAt || readAt })),
      }));
    } catch (err) {
      setError(insights.errorText(err));
    } finally {
      setMarkAllBusy(false);
    }
  };

  return (
    <main className="ti-page">
      <header className="ti-hero">
        <div><span className="ti-eyebrow">TEACHER WORKSPACE</span><h1>Thông báo</h1><p>Thông báo được gửi đến tài khoản giảng viên của bạn.</p></div>
        <button className="ti-refresh" type="button" onClick={reload} disabled={loading}><RefreshCw size={16} /> Làm mới</button>
      </header>

      <ClassAnnouncement />
      <section className="ti-panel ti-notification-panel">
        <div className="ti-notification-toolbar">
          <div className="ti-notification-summary"><span className="ti-bell-icon"><Bell size={21} /></span><div><strong>{data.unreadCount} chưa đọc</strong><small>{data.total} thông báo gần đây</small></div></div>
          <div className="ti-notification-actions">
            <select aria-label="Lọc thông báo" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">Tất cả</option><option value="UNREAD">Chưa đọc</option></select>
            <button className="ti-button-secondary" type="button" onClick={markAllRead} disabled={!data.unreadCount || markAllBusy}>{markAllBusy ? 'Đang cập nhật…' : 'Đánh dấu tất cả đã đọc'}</button>
          </div>
        </div>
        {error && <div className="ti-alert" role="alert">{error}</div>}
        {loading && <p className="ti-muted" role="status">Đang tải thông báo…</p>}
        {!loading && !error && rows.length === 0 && <div className="ti-empty"><Bell size={30} /><strong>{filter === 'UNREAD' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo'}</strong><span>Thông báo mới sẽ hiển thị tại đây khi Backend gửi đến tài khoản của bạn.</span></div>}
        <div className="ti-notification-list">
          {rows.map((item) => (
            <article className={`ti-notification-item ${item.isRead ? 'is-read' : 'is-unread'}`} key={item.notificationId}>
              <span className="ti-notification-dot" aria-hidden="true" />
              <div className="ti-notification-body"><div className="ti-notification-title-row"><h2>{item.title}</h2>{!item.isRead && <span className="ti-unread-badge">Mới</span>}</div><p>{item.message}</p><small>{item.senderName ? `Người gửi: ${item.senderName} · ` : ''}{dateTime(item.createdAt)}</small></div>
              {!item.isRead && <button className="ti-read-button" type="button" onClick={() => markRead(item)} disabled={busyId === item.notificationId || markAllBusy} aria-label="Đánh dấu đã đọc">{busyId === item.notificationId ? 'Đang lưu…' : <><Check size={16} /> Đã đọc</>}</button>}
              {item.isRead && <span className="ti-read-label"><CheckCheck size={16} /> Đã đọc</span>}
            </article>
          ))}
        </div>
      </section>

    </main>
  );
}

function ClassAnnouncement() {
  const { user } = useAuth();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    listTeacherClasses(user).then(rows => { if (active) setClasses(rows); })
      .catch(err => { if (active) setError(insights.errorText(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);
  async function send(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = fields.get('title').trim(), message = fields.get('message').trim();
    setError(''); setNotice('');
    if (!title || !message) { setError('Vui lòng nhập tiêu đề và nội dung.'); return; }
    setBusy(true);
    try {
      const result = await insights.sendClassNotification(fields.get('classId'), { title, message });
      setNotice(`Đã gửi thông báo đến ${result.recipientCount} sinh viên.`); form.reset();
    } catch (err) { setError(insights.errorText(err)); }
    finally { setBusy(false); }
  }
  return <section className="ti-panel"><h2>Gửi thông báo cho lớp</h2>
    {error && <p role="alert" className="ti-alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <form className="ti-announcement" onSubmit={send}>
      <label>Lớp học<select name="classId" required disabled={loading || busy}><option value="">{loading ? 'Đang tải…' : 'Chọn lớp'}</option>{classes.map(c => <option key={c.classId} value={c.classId}>{c.classCode} · {c.className}</option>)}</select></label>
      <label>Tiêu đề<input name="title" required maxLength={255} disabled={busy} /></label>
      <label>Nội dung<textarea name="message" required maxLength={5000} rows={4} disabled={busy} /></label>
      <button className="ti-refresh" type="submit" disabled={busy || loading || !classes.length}>{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button>
    </form>
  </section>;
}
