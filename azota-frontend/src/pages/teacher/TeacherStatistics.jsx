import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, ClipboardCheck, RefreshCw, School, Trophy, Users } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import * as teacherService from '../../services/teacherService';
import * as insights from '../../services/teacherInsightsService';
import '../../styles/TeacherInsights.css';

const number = (value) => Number(value || 0).toLocaleString('vi-VN');
const score = (value) => Number(value || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const RANGES = [
  { key: 'range_0_2', label: 'Dưới 2' },
  { key: 'range_2_4', label: '2 – dưới 4' },
  { key: 'range_4_6', label: '4 – dưới 6' },
  { key: 'range_6_8', label: '6 – dưới 8' },
  { key: 'range_8_10', label: '8 – 10' },
];

function StatCard({ title, value, detail, icon: Icon, tone }) {
  return (
    <article className={`ti-stat-card ${tone}`}>
      <div className="ti-stat-copy"><span>{title}</span><strong>{value == null ? "—" : number(value)}</strong><small>{detail}</small></div>
      <span className="ti-stat-icon"><Icon size={22} /></span>
    </article>
  );
}

export default function TeacherStatistics() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [exams, setExams] = useState([]);
  const [examListLoading, setExamListLoading] = useState(true);
  const [examListError, setExamListError] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [examStatsState, setExamStatsState] = useState({ examId: '', data: null, error: '' });
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => {
    setSummaryLoading(true);
    setSummaryError('');
    setExamListLoading(true);
    setExamListError('');
    setExamStatsState({ examId: '', data: null, error: '' });
    setRefreshKey((value) => value + 1);
  }, []);

  const examStats = selectedExamId && examStatsState.examId === selectedExamId
    ? examStatsState.data
    : null;
  const examStatsError = selectedExamId && examStatsState.examId === selectedExamId
    ? examStatsState.error
    : '';
  const examStatsLoading = Boolean(selectedExamId) && examStatsState.examId !== selectedExamId;

  useEffect(() => {
    let active = true;
    insights.getTeacherStatistics()
      .then((data) => { if (active) setSummary(data); })
      .catch((error) => { if (active) setSummaryError(insights.errorText(error)); })
      .finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    async function load() {
      const teacherClasses = await teacherService.teacherClasses(user);
      const results = await Promise.allSettled(
        teacherClasses.map(async (classRoom) => {
          const rows = await teacherService.exams(classRoom.classId);
          return (Array.isArray(rows) ? rows : []).map((exam) => ({
            ...exam,
            classId: classRoom.classId,
            className: classRoom.className,
            classCode: classRoom.classCode,
          }));
        }),
      );
      const failed = results.some((result) => result.status === 'rejected');
      const allExams = results.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
      if (active) {
        setExams(allExams);
        setExamListError(failed ? 'Một số lớp không tải được danh sách bài thi. Dữ liệu các lớp còn lại vẫn được hiển thị.' : '');
        setSelectedExamId((current) => allExams.some((exam) => exam.examId === current) ? current : (allExams[0]?.examId || ''));
      }
    }
    load()
      .catch((error) => { if (active) setExamListError(insights.errorText(error)); })
      .finally(() => { if (active) setExamListLoading(false); });
    return () => { active = false; };
  }, [user, refreshKey]);

  useEffect(() => {
    let active = true;
    if (!selectedExamId) return () => { active = false; };

    const requestedExamId = selectedExamId;
    insights.getExamStatistics(requestedExamId)
      .then((data) => {
        if (active) setExamStatsState({ examId: requestedExamId, data, error: '' });
      })
      .catch((error) => {
        if (active) setExamStatsState({ examId: requestedExamId, data: null, error: insights.errorText(error) });
      });
    return () => { active = false; };
  }, [selectedExamId, refreshKey]);

  const selectedExam = useMemo(() => exams.find((exam) => exam.examId === selectedExamId), [exams, selectedExamId]);
  const totalAttempts = Number(examStats?.totalAttempts || 0);
  const passRate = totalAttempts ? (Number(examStats?.passCount || 0) / totalAttempts) * 100 : 0;

  return (
    <main className="ti-page">
      <header className="ti-hero">
        <div><span className="ti-eyebrow">TEACHER WORKSPACE</span><h1>Thống kê giảng dạy</h1><p>Theo dõi lớp học, bài tập cần chấm và kết quả các bài thi của bạn.</p></div>
        <button className="ti-refresh" type="button" onClick={reload}><RefreshCw size={16} /> Làm mới</button>
      </header>

      {summaryError && <div className="ti-alert" role="alert">Không tải được thống kê tổng quan: {summaryError}</div>}
      <section className="ti-stats-grid" aria-label="Thống kê tổng quan">
        <StatCard title="Lớp phụ trách" value={summary?.totalClasses} detail="Theo dữ liệu Backend" icon={School} tone="blue" />
        <StatCard title="Sinh viên phụ trách" value={summary?.totalStudents} detail="Thành viên đang học, không đếm trùng" icon={Users} tone="blue" />
        <StatCard title="Bài nộp chờ chấm" value={summary?.totalUnCheckedSubmissions} detail="Trạng thái SUBMITTED / LATE" icon={ClipboardCheck} tone="orange" />
        <StatCard title="Bài thi" value={summary?.totalExams} detail="Trong các lớp phụ trách" icon={BookOpen} tone="purple" />
      </section>
      {summaryLoading && <p className="ti-muted" role="status">Đang tải thống kê tổng quan…</p>}
      {!summaryLoading && !summaryError && !summary && <p className="ti-empty">Backend chưa trả dữ liệu thống kê.</p>}

      <section className="ti-panel">
        <div className="ti-panel-heading"><div><h2><BarChart3 size={20} /> Phân bố điểm bài thi</h2><p>Chọn bài thi để xem thống kê lượt làm và kết quả.</p></div></div>
        {examListError && <div className="ti-alert" role="alert">{examListError}</div>}
        <label className="ti-select-label">Bài thi
          <select value={selectedExamId} onChange={(event) => setSelectedExamId(event.target.value)} disabled={examListLoading || exams.length === 0}>
            <option value="">{examListLoading ? 'Đang tải bài thi…' : 'Chọn bài thi'}</option>
            {exams.map((exam) => <option key={exam.examId} value={exam.examId}>{exam.classCode} · {exam.title}</option>)}
          </select>
        </label>
        {!examListLoading && exams.length === 0 && <div className="ti-empty">Chưa có bài thi trong các lớp bạn phụ trách.</div>}
        {examStatsError && <div className="ti-alert" role="alert">Không tải được thống kê bài thi: {examStatsError}</div>}
        {examStatsLoading && <p className="ti-muted" role="status">Đang tải kết quả bài thi…</p>}
        {examStats && !examStatsLoading && (
          <>
            <div className="ti-exam-caption"><strong>{selectedExam?.title}</strong><span>{selectedExam?.className}</span></div>
            <div className="ti-exam-kpis">
              <div><small>Tổng lượt nộp</small><strong>{number(examStats.totalAttempts)}</strong></div>
              <div><small>Điểm trung bình</small><strong>{score(examStats.averageScore)}</strong></div>
              <div><small>Điểm cao nhất</small><strong>{score(examStats.highestScore)}</strong></div>
              <div><small>Điểm thấp nhất</small><strong>{score(examStats.lowestScore)}</strong></div>
              <div><small>Tỷ lệ đạt (từ 5 điểm)</small><strong>{score(passRate)}%</strong></div>
              <div><small>Số lượt đạt</small><strong>{number(examStats.passCount)}</strong></div>
            </div>
            <div className="ti-chart-title"><Trophy size={17} /> Phân bố theo khoảng điểm</div>
            <div className="ti-bars">
              {RANGES.map((range) => {
                const value = Number(examStats[range.key] || 0);
                const width = totalAttempts ? (value / totalAttempts) * 100 : 0;
                return <div className="ti-bar-row" key={range.key}><span>{range.label}</span><div className="ti-bar-track"><div className="ti-bar-fill" style={{ width: `${width}%` }} /></div><strong>{value == null ? "—" : number(value)}</strong></div>;
              })}
            </div>
            <p className="ti-footnote">Thống kê lấy từ các lượt thi SUBMITTED, AUTO_SUBMITTED và GRADED theo Backend.</p>
          </>
        )}
      </section>
      <p className="ti-footnote">Số liệu tổng quan chỉ gồm các trường Backend hiện cung cấp: lớp phụ trách, sinh viên đang học, bài nộp chưa chấm và số bài thi.</p>
    </main>
  );
}
