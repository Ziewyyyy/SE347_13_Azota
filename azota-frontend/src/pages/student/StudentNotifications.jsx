import { useEffect, useState } from "react";
import {
  getStudentNotificationErrorMessage,
  listStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
} from "../../services/studentNotificationService";
import "../../styles/StudentNotifications.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";

export default function StudentNotifications() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    listStudentNotifications()
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(getStudentNotificationErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const reload = async () => {
    setLoading(true);
    setError("");
    try { setData(await listStudentNotifications()); }
    catch (requestError) { setError(getStudentNotificationErrorMessage(requestError)); }
    finally { setLoading(false); }
  };

  const markOne = async (notificationId) => {
    setBusyId(notificationId);
    setActionError("");
    try {
      const updated = await markStudentNotificationRead(notificationId);
      setData((current) => ({
        ...current,
        unreadCount: Math.max(0, current.unreadCount - 1),
        notifications: current.notifications.map((item) => item.notificationId === notificationId ? { ...item, isRead: true, readAt: updated.readAt } : item),
      }));
    } catch (requestError) { setActionError(getStudentNotificationErrorMessage(requestError)); }
    finally { setBusyId(""); }
  };

  const markAll = async () => {
    setBusyId("all");
    setActionError("");
    try {
      await markAllStudentNotificationsRead();
      setData((current) => ({ ...current, unreadCount: 0, notifications: current.notifications.map((item) => ({ ...item, isRead: true })) }));
    } catch (requestError) { setActionError(getStudentNotificationErrorMessage(requestError)); }
    finally { setBusyId(""); }
  };

  return (
    <div className="student-notifications-page">
      <div className="student-notifications-header">
        <div><h1>Thông báo</h1><p>{data ? `${data.unreadCount} thông báo chưa đọc` : "Thông báo của bạn"}</p></div>
        <div className="student-notifications-actions">
          <button type="button" onClick={reload} disabled={loading || Boolean(busyId)}>Làm mới</button>
          <button type="button" onClick={markAll} disabled={loading || Boolean(busyId) || !data?.unreadCount}>Đánh dấu tất cả đã đọc</button>
        </div>
      </div>
      {loading && <p role="status">Đang tải thông báo...</p>}
      {error && <p className="student-notifications-error" role="alert">{error}</p>}
      {actionError && <p className="student-notifications-error" role="alert">{actionError}</p>}
      {!loading && data && (data.notifications.length === 0 ? <p>Bạn chưa có thông báo nào.</p> : (
        <div className="student-notification-list">
          {data.notifications.map((item) => (
            <article className={`student-notification-card ${item.isRead ? "read" : "unread"}`} key={item.notificationId}>
              <div>
                <h2>{item.title}</h2>
                <p>{item.message}</p>
                <small>{item.senderName ? `${item.senderName} · ` : ""}{formatDate(item.createdAt)}</small>
              </div>
              {!item.isRead && <button type="button" onClick={() => markOne(item.notificationId)} disabled={Boolean(busyId)}>{busyId === item.notificationId ? "Đang lưu..." : "Đánh dấu đã đọc"}</button>}
            </article>
          ))}
        </div>
      ))}
    </div>
  );
}
