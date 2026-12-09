import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Search,
  Users,
  ClipboardCheck,
  Activity,
  Award,
  Clock,
  ChevronDown,
  ChevronUp,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { STATION_META } from '../data/cases';
import {
  deleteLabSessionAsTeacher,
  getBulgarianGrade,
  LabSessionRecord,
  LoginLogRecord,
  StudentProfile,
  subscribeAllLabSessions,
  subscribeAllLoginLogs,
  subscribeAllStudents,
} from '../utils/tracking';
import { labAudio } from '../utils/audio';

interface TeacherDashboardProps {
  onClose: () => void;
}

type DashboardTab = 'students' | 'sessions' | 'logs';
type DateScope = 'today' | 'all';

function formatBgDateTime(ms?: number | null): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('bg-BG', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isSameLocalDay(ms?: number | null): boolean {
  if (!ms) return false;
  const d = new Date(ms);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function getStatusBadge(status: LabSessionRecord['status']) {
  switch (status) {
    case 'completed':
      return { label: 'Завършен', cls: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60' };
    case 'timed_out':
      return { label: 'Изтекло време', cls: 'bg-amber-950/70 text-amber-300 border-amber-700/60' };
    case 'abandoned':
      return { label: 'Прекъснат', cls: 'bg-slate-800/80 text-slate-300 border-slate-700' };
    default:
      return { label: 'В процес', cls: 'bg-cyan-950/70 text-cyan-300 border-cyan-700/60' };
  }
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onClose }) => {
  const [tab, setTab] = useState<DashboardTab>('students');
  const [dateScope, setDateScope] = useState<DateScope>('all');
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [sessions, setSessions] = useState<LabSessionRecord[]>([]);
  const [logs, setLogs] = useState<LoginLogRecord[]>([]);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const unsubStudents = subscribeAllStudents(setStudents);
    const unsubSessions = subscribeAllLabSessions(setSessions);
    const unsubLogs = subscribeAllLoginLogs(setLogs);
    return () => {
      unsubStudents();
      unsubSessions();
      unsubLogs();
    };
  }, []);

  const searchLower = search.trim().toLowerCase();

  const filteredStudents = useMemo(() => {
    return students.filter((st) => {
      if (dateScope === 'today' && !isSameLocalDay(st.lastLoginAt?.toMillis())) {
        return false;
      }
      if (!searchLower) return true;
      return (
        st.displayName.toLowerCase().includes(searchLower) ||
        st.email.toLowerCase().includes(searchLower) ||
        (st.className || '').toLowerCase().includes(searchLower)
      );
    });
  }, [students, dateScope, searchLower]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((sess) => {
      if (dateScope === 'today' && !isSameLocalDay(sess.startedAt?.toMillis())) {
        return false;
      }
      if (!searchLower) return true;
      return (
        sess.studentName.toLowerCase().includes(searchLower) ||
        sess.studentEmail.toLowerCase().includes(searchLower) ||
        (sess.className || '').toLowerCase().includes(searchLower) ||
        sess.caseCode.toLowerCase().includes(searchLower)
      );
    });
  }, [sessions, dateScope, searchLower]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (dateScope === 'today' && !isSameLocalDay(log.createdAt?.toMillis())) {
        return false;
      }
      if (!searchLower) return true;
      return (
        log.studentName.toLowerCase().includes(searchLower) ||
        log.studentEmail.toLowerCase().includes(searchLower) ||
        (log.className || '').toLowerCase().includes(searchLower)
      );
    });
  }, [logs, dateScope, searchLower]);

  const kpis = useMemo(() => {
    const loggedTodayCount = students.filter((s) =>
      isSameLocalDay(s.lastLoginAt?.toMillis()),
    ).length;
    const activeNowCount = sessions.filter(
      (s) =>
        s.status === 'in_progress' &&
        s.updatedAt &&
        Date.now() - s.updatedAt.toMillis() < 20 * 60 * 1000,
    ).length;
    const completedList = filteredSessions.filter(
      (s) => s.status === 'completed' || s.status === 'timed_out',
    );
    const avgScore =
      completedList.length > 0
        ? Math.round(
            completedList.reduce((sum, s) => sum + s.totalScore, 0) / completedList.length,
          )
        : 0;
    const avgPct = Math.round((avgScore / 500) * 100);
    const avgGrade = getBulgarianGrade(avgPct);
    return {
      totalStudents: students.length,
      loggedTodayCount,
      activeNowCount,
      completedCount: completedList.length,
      avgScore,
      avgGrade,
    };
  }, [students, sessions, filteredSessions]);

  const activeSessionByUid = useMemo(() => {
    const map = new Map<string, LabSessionRecord>();
    for (const sess of sessions) {
      if (!map.has(sess.uid)) {
        map.set(sess.uid, sess);
      }
    }
    return map;
  }, [sessions]);

  const handleExportCsv = () => {
    labAudio.playClick();
    const header = [
      'Ученик',
      'Имейл',
      'Клас',
      '№',
      'Брой влизания',
      'Последно влизане',
      'Започнати упражнения',
      'Завършени упражнения',
      'Най-добър резултат (/500)',
      'Оценка',
    ];

    const rows = filteredStudents.map((st) => {
      const pct = Math.round(((st.bestScore || 0) / 500) * 100);
      const grade = st.bestScore > 0 ? getBulgarianGrade(pct).numeric : '—';
      return [
        st.displayName,
        st.email,
        st.className || '',
        st.studentNumber > 0 ? String(st.studentNumber) : '',
        String(st.loginCount || 0),
        formatBgDateTime(st.lastLoginAt?.toMillis()),
        String(st.totalSessions || 0),
        String(st.completedSessions || 0),
        String(st.bestScore || 0),
        grade,
      ];
    });

    const escapeCsv = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
    const csvContent =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map(escapeCsv).join(';')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kardiolab_otchet_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDeleteSession = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      await deleteLabSessionAsTeacher(sessionId);
      if (expandedSessionId === sessionId) setExpandedSessionId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#070B10] text-slate-100">
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0A1018] px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onClose();
            }}
            className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 bg-[#121C29] px-3 text-xs font-medium text-slate-200 hover:bg-[#192738]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Обратно към лабораторията</span>
          </button>
          <div>
            <h1 className="font-display text-base font-bold text-white md:text-lg">
              Дневник на учителя — Отчет 1:1
            </h1>
            <div className="text-xs text-slate-400">
              Домейн <span className="font-mono-tabular text-cyan-400">@pghtt.net</span> · Отчитане
              в реално време
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0D1520] p-1">
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setDateScope('today');
              }}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                dateScope === 'today' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Днес
            </button>
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setDateScope('all');
              }}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                dateScope === 'all' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Всички записи
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Download className="h-4 w-4" />
            <span>Експорт CSV</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#0D141E] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Регистрирани ученици</span>
                <Users className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                {kpis.totalStudents}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Влезли днес:{' '}
                <span className="font-mono-tabular font-semibold text-emerald-400">
                  {kpis.loggedTodayCount}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D141E] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Активни в момента</span>
                <Activity className="h-4 w-4 text-rose-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                {kpis.activeNowCount}
              </div>
              <div className="mt-1 text-xs text-slate-400">Работещи по станциите сега</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D141E] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Завършени упражнения</span>
                <ClipboardCheck className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                {kpis.completedCount}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {dateScope === 'today' ? 'За днешния ден' : 'Общо за периода'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D141E] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Среден успех</span>
                <Award className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold text-white">
                  {kpis.completedCount > 0 ? kpis.avgGrade.numeric : '—'}
                </span>
                {kpis.completedCount > 0 && (
                  <span className="font-mono-tabular text-xs text-slate-400">
                    ({kpis.avgScore}/500 т.)
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {kpis.completedCount > 0 ? kpis.avgGrade.label : 'Няма завършени'}
              </div>
            </div>
          </div>

          {/* Filter & Tabs Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0D141E] p-1">
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setTab('students');
                }}
                className={`flex h-9 items-center gap-2 rounded-md px-3.5 text-xs font-medium transition-colors ${
                  tab === 'students' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Ученици ({filteredStudents.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setTab('sessions');
                }}
                className={`flex h-9 items-center gap-2 rounded-md px-3.5 text-xs font-medium transition-colors ${
                  tab === 'sessions' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Упражнения ({filteredSessions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setTab('logs');
                }}
                className={`flex h-9 items-center gap-2 rounded-md px-3.5 text-xs font-medium transition-colors ${
                  tab === 'logs' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Влизания ({filteredLogs.length})</span>
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Търси име, @pghtt.net или клас..."
                className="h-10 w-full rounded-lg border border-slate-800 bg-[#0D141E] pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Tab 1: Students Roster */}
          {tab === 'students' && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B111A]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0F1723] text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Ученик</th>
                      <th className="px-4 py-3 font-semibold">Клас / №</th>
                      <th className="px-4 py-3 font-semibold">Текущ статус</th>
                      <th className="px-4 py-3 font-semibold">Влизания</th>
                      <th className="px-4 py-3 font-semibold">Последно влизане</th>
                      <th className="px-4 py-3 font-semibold">Завършени</th>
                      <th className="px-4 py-3 font-semibold">Най-добър резултат</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                          Няма намерени ученици за избрания филтър.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((st) => {
                        const latestSess = activeSessionByUid.get(st.uid);
                        const isWorkingNow =
                          latestSess &&
                          latestSess.status === 'in_progress' &&
                          latestSess.updatedAt &&
                          Date.now() - latestSess.updatedAt.toMillis() < 20 * 60 * 1000;
                        const bestPct = Math.round(((st.bestScore || 0) / 500) * 100);
                        const bestGrade = getBulgarianGrade(bestPct);

                        return (
                          <tr key={st.uid} className="hover:bg-[#111A27]">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-100">{st.displayName}</div>
                              <div className="font-mono-tabular text-[11px] text-slate-400">
                                {st.email}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-slate-300">
                              {st.className || '—'}
                              {st.studentNumber > 0 ? ` · №${st.studentNumber}` : ''}
                            </td>
                            <td className="px-4 py-3">
                              {isWorkingNow ? (
                                <span className="inline-flex items-center gap-1.5 rounded border border-cyan-700/60 bg-cyan-950/60 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                                  {latestSess.caseCode} · Станция {latestSess.activeStation} (
                                  {latestSess.completedCount}/5)
                                </span>
                              ) : latestSess ? (
                                <span className="text-slate-400">
                                  Последно: {latestSess.caseCode} ({latestSess.totalScore}/500)
                                </span>
                              ) : (
                                <span className="text-slate-500">Само вход</span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular font-semibold text-slate-200">
                              {st.loginCount}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-slate-300">
                              {formatBgDateTime(st.lastLoginAt?.toMillis())}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-slate-300">
                              {st.completedSessions} / {st.totalSessions}
                            </td>
                            <td className="px-4 py-3">
                              {st.bestScore > 0 ? (
                                <div className="flex items-baseline gap-2">
                                  <span className={`font-mono-tabular font-bold ${bestGrade.tone}`}>
                                    {bestGrade.numeric}
                                  </span>
                                  <span className="font-mono-tabular text-slate-300">
                                    {st.bestScore}/500
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 2: Detailed Lab Sessions */}
          {tab === 'sessions' && (
            <div className="flex flex-col gap-2.5">
              {filteredSessions.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0B111A] p-8 text-center text-xs text-slate-400">
                  Няма записани лабораторни упражнения за избрания филтър.
                </div>
              ) : (
                filteredSessions.map((sess) => {
                  const badge = getStatusBadge(sess.status);
                  const expanded = expandedSessionId === sess.id;
                  const stations = [
                    sess.station1,
                    sess.station2,
                    sess.station3,
                    sess.station4,
                    sess.station5,
                  ];
                  return (
                    <div
                      key={sess.id}
                      className="rounded-xl border border-slate-800 bg-[#0B111A] overflow-hidden"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {sess.studentName}
                            </span>
                            {sess.className && (
                              <span className="font-mono-tabular text-xs text-slate-400">
                                ({sess.className}
                                {sess.studentNumber > 0 ? ` №${sess.studentNumber}` : ''})
                              </span>
                            )}
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="font-mono-tabular text-cyan-400">{sess.caseCode}</span>
                            <span>· {sess.caseName}</span>
                            <span>
                              · {sess.mode === 'exam' ? 'Изпит' : 'Практикум'}
                            </span>
                            <span>· Начало: {formatBgDateTime(sess.startedAt?.toMillis())}</span>
                          </div>
                        </div>

                        {/* Mini Station Pills 1..5 */}
                        <div className="flex items-center gap-1.5">
                          {stations.map((st, idx) => (
                            <div
                              key={idx}
                              title={`Станция ${idx + 1}: ${st.score}/100`}
                              className={`flex h-7 w-10 items-center justify-center rounded border font-mono-tabular text-[11px] font-semibold ${
                                st.completed
                                  ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300'
                                  : 'border-slate-800 bg-[#101824] text-slate-500'
                              }`}
                            >
                              {st.completed ? st.score : `С${idx + 1}`}
                            </div>
                          ))}
                        </div>

                        {/* Total & Actions */}
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="font-mono-tabular text-sm font-bold text-white">
                              {sess.totalScore}/500 т.{' '}
                              <span className="text-cyan-400">({sess.gradeNumeric})</span>
                            </div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              Време: {formatDuration(sess.elapsedSeconds)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              labAudio.playClick();
                              setExpandedSessionId(expanded ? null : sess.id);
                            }}
                            aria-label="Детайли по станции"
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#121B28] text-slate-300 hover:text-white"
                          >
                            {expanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === sess.id}
                            onClick={() => handleDeleteSession(sess.id)}
                            aria-label="Изтрий запис"
                            title="Изтрий пробен запис"
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-[#121B28] text-slate-400 hover:border-rose-700 hover:text-rose-400 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="border-t border-slate-800 bg-[#080D14] px-4 py-3">
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-5">
                            {STATION_META.map((meta, idx) => {
                              const snap = stations[idx];
                              return (
                                <div
                                  key={meta.id}
                                  className="rounded-lg border border-slate-800/90 bg-[#0D1520] p-3"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-semibold text-slate-200">
                                      {meta.id}. {meta.shortTitle}
                                    </span>
                                    {snap.completed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                      <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                                    )}
                                  </div>
                                  <div className="mt-1 font-mono-tabular text-xs font-bold text-cyan-400">
                                    {snap.score} / {meta.maxPoints} т.
                                  </div>
                                  {snap.recordedValue && (
                                    <div className="mt-1 font-mono-tabular text-[11px] text-amber-300">
                                      Измерено: {snap.recordedValue}
                                    </div>
                                  )}
                                  <p className="mt-1 text-[11px] leading-snug text-slate-400">
                                    {snap.summary || 'Станцията не е завършена'}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 3: Chronological Login Feed */}
          {tab === 'logs' && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B111A]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0F1723] text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Час и дата</th>
                      <th className="px-4 py-3 font-semibold">Ученик</th>
                      <th className="px-4 py-3 font-semibold">Клас</th>
                      <th className="px-4 py-3 font-semibold">Събитие</th>
                      <th className="px-4 py-3 font-semibold">Детайли</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Няма записани събития за избрания филтър.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => {
                        const eventLabel =
                          log.eventType === 'login'
                            ? 'Влизане в системата'
                            : log.eventType === 'session_start'
                              ? 'Старт на упражнение'
                              : 'Завършено упражнение';
                        const eventColor =
                          log.eventType === 'login'
                            ? 'text-cyan-400'
                            : log.eventType === 'session_start'
                              ? 'text-amber-300'
                              : 'text-emerald-400';

                        return (
                          <tr key={log.id} className="hover:bg-[#111A27]">
                            <td className="px-4 py-2.5 font-mono-tabular text-slate-300">
                              {formatBgDateTime(log.createdAt?.toMillis())}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="font-semibold text-slate-100">
                                {log.studentName}
                              </span>{' '}
                              <span className="font-mono-tabular text-[11px] text-slate-400">
                                ({log.studentEmail})
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono-tabular text-slate-300">
                              {log.className || '—'}
                            </td>
                            <td className={`px-4 py-2.5 font-medium ${eventColor}`}>
                              {eventLabel}
                            </td>
                            <td className="px-4 py-2.5 font-mono-tabular text-slate-300">
                              {log.caseId
                                ? `${log.caseId}${log.mode ? ` · ${log.mode === 'exam' ? 'Изпит' : 'Практикум'}` : ''}${log.eventType === 'session_complete' ? ` · ${log.score}/500 т.` : ''}`
                                : 'Google @pghtt.net'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
