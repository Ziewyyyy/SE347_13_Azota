import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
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
      <p className="ti-footnote">Hiện Backend hỗ trợ xem thông báo và cập nhật trạng thái đã đọc. Chức năng giảng viên tạo/gửi thông báo cho lớp chưa có API công khai nên chưa hiển thị form gửi để tránh tạo thao tác không hoạt động.</p>
    </main>
  );
}
