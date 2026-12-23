import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Flame,
  Brain,
  Target,
  Trophy,
  CalendarClock,
  AlertTriangle,
  PenTool,
  CheckSquare,
  Headphones,
  ArrowRight,
  RefreshCw,
  BookOpen,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { fetchSrsStats } from '../core/services/srsService'

const MASTERY_COLORS = {
  learning: '#f59e0b', // amber-500
  review: '#6366f1',   // indigo-500
  mastered: '#10b981', // emerald-500
}

const STATUS_BADGE = {
  learning: {
    label: 'Aprendiendo',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300/60 dark:border-amber-700/60',
  },
  review: {
    label: 'En repaso',
    className: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-300/60 dark:border-indigo-700/60',
  },
  mastered: {
    label: 'Dominada',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-700/60',
  },
}

const formatInterval = (days) => {
  if (!days || days <= 0) return '10 min'
  if (days < 1) return '< 1 día'
  const rounded = Math.round(days)
  return rounded === 1 ? '1 día' : `${rounded} días`
}

const formatNextReview = (isoString) => {
  if (!isoString) return 'Sin programar'
  const date = new Date(isoString)
  const now = new Date()
  if (date <= now) return 'Pendiente ahora'
  const diffHours = Math.round((date - now) / (1000 * 60 * 60))
  if (diffHours < 24) return `En ${Math.max(1, diffHours)}h`
  const diffDays = Math.ceil(diffHours / 24)
  return diffDays === 1 ? 'Mañana' : `En ${diffDays} días`
}

const ActivityTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload
  if (!row) return null
  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-black text-slate-900 dark:text-white mb-1">{label}</p>
      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">Correctas: {row.correct}</p>
      <p className="text-rose-600 dark:text-rose-400 font-semibold">Incorrectas: {row.incorrect}</p>
      <p className="text-indigo-600 dark:text-indigo-400 font-bold mt-1">
        Precisión: {row.total > 0 ? `${row.accuracy}%` : '—'}
      </p>
    </div>
  )
}

const ForecastTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value ?? 0
  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 shadow-lg text-xs">
      <p className="font-black text-slate-900 dark:text-white">{label}</p>
      <p className="text-violet-600 dark:text-violet-400 font-semibold">
        {count} {count === 1 ? 'palabra a repasar' : 'palabras a repasar'}
      </p>
    </div>
  )
}

export const StatsDashboardPage = () => {
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const [days, setDays] = useState(14)
  const [activeTab, setActiveTab] = useState('due') // 'due' | 'weakest'

  const { data: stats, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['srs-stats', days],
    queryFn: () => fetchSrsStats(days),
    staleTime: 30 * 1000,
  })

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl px-4 py-8 flex flex-col gap-6">
        <div className="h-24 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-80 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      </div>
    )
  }

  if (isError || !stats) {
    return (
      <div className="w-full max-w-xl text-center p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <p className="text-rose-500 font-bold mb-3">No se pudieron cargar las estadísticas SRS.</p>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          Verificá que el backend FastAPI esté corriendo en el puerto 8000.
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="px-5 py-2.5 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary-hover transition-colors"
        >
          Reintentar
        </button>
      </div>
    )
  }

  const { kpis, daily_activity, mastery_distribution, upcoming_reviews, mode_breakdown, due_words_list, weakest_words } = stats
  const hasAnyData = kpis.total_exercises > 0 || kpis.total_tracked_words > 0
  const pieHasValues = mastery_distribution.some((item) => item.value > 0)
  const displayedWords = activeTab === 'due' ? due_words_list : weakest_words

  return (
    <motion.div
      key="stats-dashboard"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -12 }}
      transition={{ duration: 0.25 }}
      className="w-full max-w-6xl px-4 pb-12 flex flex-col gap-6"
    >
      {/* ================= HERO HEADER & SRS LAUNCHER ================= */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 md:p-7 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-black uppercase tracking-wider mb-2.5">
            <Brain size={14} />
            <span>Repetición Espaciada (SM-2)</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Panel de Progreso y Retención
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            Seguimiento automático de rachas, precisión y palabras programadas según el algoritmo SM-2.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/exercise/srs/fill')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-sm transition-colors"
          >
            <PenTool size={15} />
            <span>Repasar · Escribir</span>
            {kpis.due_today > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black">
                {kpis.due_today}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate('/exercise/srs/choice')}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition-colors"
          >
            <CheckSquare size={15} />
            <span>Opciones</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/exercise/srs/listen')}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs transition-colors"
          >
            <Headphones size={15} />
            <span>Listening</span>
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            aria-label="Actualizar estadísticas"
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            title="Actualizar estadísticas"
          >
            <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </section>

      {/* ================= KPI CARDS ================= */}
      <section aria-label="Indicadores clave de aprendizaje" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Racha */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Racha Actual
            </span>
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Flame size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-slate-900 dark:text-white">
              {kpis.current_streak_days}{' '}
              <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                {kpis.current_streak_days === 1 ? 'día' : 'días'}
              </span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Mejor racha: <strong className="text-slate-700 dark:text-slate-200">{kpis.longest_streak_days} días</strong>
            </p>
          </div>
        </div>

        {/* KPI 2: Por repasar hoy */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-900/70 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pendientes Hoy
            </span>
            <div className="p-2 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <CalendarClock size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-violet-600 dark:text-violet-400">
              {kpis.due_today}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Vencidas ahora: <strong className="text-slate-700 dark:text-slate-200">{kpis.overdue_now}</strong>
            </p>
          </div>
        </div>

        {/* KPI 3: Precisión / Retención */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Retención Global
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Target size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-slate-900 dark:text-white">
              {kpis.overall_accuracy}%
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Hoy: <strong className="text-slate-700 dark:text-slate-200">{kpis.today_exercises} ejercicios</strong> ({kpis.today_accuracy}%)
            </p>
          </div>
        </div>

        {/* KPI 4: Vocabulario rastreado */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Vocabulario SRS
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Trophy size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-slate-900 dark:text-white">
              {kpis.total_tracked_words}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Dominadas: <strong className="text-emerald-600 dark:text-emerald-400">{kpis.mastered_words}</strong> · En repaso:{' '}
              <strong className="text-indigo-600 dark:text-indigo-400">{kpis.review_words}</strong>
            </p>
          </div>
        </div>
      </section>

      {!hasAnyData ? (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center flex flex-col items-center gap-4">
          <div className="p-4 rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <BookOpen size={28} />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Todavía no registraste prácticas
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1">
              Cada ejercicio que respondas en Escribir, Opciones o Listening alimenta automáticamente tu curva de memoria SM-2 y tus estadísticas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/exercise/srs/fill')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-primary hover:bg-primary-hover text-white font-bold text-sm shadow-sm transition-colors"
          >
            <span>Empezar primera práctica</span>
            <ArrowRight size={16} />
          </button>
        </section>
      ) : (
        <>
          {/* ================= GRÁFICOS PRINCIPALES (RECHARTS) ================= */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Gráfico 1: Actividad y Precisión Diaria */}
            <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Actividad y Retención Diaria
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ejercicios correctos vs. incorrectos y porcentaje de acierto
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1" role="group" aria-label="Rango de días">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                        days === d
                          ? 'bg-white dark:bg-slate-900 text-primary shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={daily_activity} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ActivityTooltip />} />
                    <Bar yAxisId="left" dataKey="correct" name="Correctas" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                    <Bar yAxisId="left" dataKey="incorrect" name="Incorrectas" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="accuracy"
                      name="Precisión (%)"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Leyenda explícita accesible */}
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Correctas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Incorrectas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-indigo-500" /> Precisión (%)
                </span>
              </div>
            </div>

            {/* Gráfico 2: Distribución de Dominio */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Dominio del Vocabulario
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Distribución actual por fase SM-2
                </p>
              </div>

              <div className="h-48 w-full flex items-center justify-center">
                {pieHasValues ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={mastery_distribution}
                        dataKey="value"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {mastery_distribution.map((entry) => (
                          <Cell key={entry.key} fill={MASTERY_COLORS[entry.key] || '#64748b'} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-slate-400">Sin palabras registradas aún</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                {mastery_distribution.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-2.5 border border-slate-200/70 dark:border-slate-700/70"
                  >
                    <div className="flex items-center justify-center gap-1.5 mb-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: MASTERY_COLORS[entry.key] }}
                      />
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {entry.label}
                      </span>
                    </div>
                    <p className="text-lg font-black text-slate-900 dark:text-white">{entry.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ================= PRONÓSTICO 7 DÍAS + MODALIDADES ================= */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Pronóstico de Repasos */}
            <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Pronóstico de Repasos (Próximos 7 días)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Carga diaria estimada según las fechas de próximo repaso SM-2
                </p>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={upcoming_reviews} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ForecastTooltip />} />
                    <Bar dataKey="due_count" name="Palabras" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Rendimiento por Modalidad */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Rendimiento por Modo
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Precisión acumulada en cada modalidad de práctica
                </p>
              </div>
              <div className="flex flex-col gap-4 mt-1">
                {mode_breakdown.map((item) => (
                  <div key={item.mode} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-800 dark:text-slate-200">{item.label}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.total > 0 ? `${item.accuracy}% (${item.correct}/${item.total})` : 'Sin datos'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{ width: `${item.total > 0 ? item.accuracy : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ================= TABLA ACCIONABLE DE PALABRAS (PENDIENTES / DIFÍCILES) ================= */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="srs-words-table-title" className="text-base font-black text-slate-900 dark:text-white">
                  {activeTab === 'due' ? 'Palabras Pendientes de Repaso' : 'Palabras con Mayor Dificultad'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeTab === 'due'
                    ? 'Priorizadas por fecha de vencimiento y menor factor de facilidad.'
                    : 'Ordenadas por cantidad de fallos (lapses) y menor facilidad SM-2.'}
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('due')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === 'due'
                      ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CalendarClock size={14} />
                  <span>Pendientes ({due_words_list.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('weakest')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === 'weakest'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <AlertTriangle size={14} />
                  <span>Más difíciles ({weakest_words.length})</span>
                </button>
              </div>
            </div>

            {displayedWords.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {activeTab === 'due'
                  ? '¡Excelente! No tenés palabras vencidas para repasar hoy.'
                  : 'Todavía no hay palabras registradas con fallos.'}
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="srs-words-table-title"
                className="overflow-x-auto max-h-96 rounded-2xl border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th scope="col" className="py-3 px-4 font-bold">Palabra</th>
                      <th scope="col" className="py-3 px-4 font-bold">Estado</th>
                      <th scope="col" className="py-3 px-4 font-bold">Precisión</th>
                      <th scope="col" className="py-3 px-4 font-bold">Intervalo</th>
                      <th scope="col" className="py-3 px-4 font-bold">Facilidad</th>
                      <th scope="col" className="py-3 px-4 font-bold">Próximo repaso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedWords.map((item) => {
                      const badge = STATUS_BADGE[item.status] || STATUS_BADGE.learning
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <th scope="row" className="py-3 px-4 font-black text-slate-900 dark:text-white whitespace-nowrap">
                            {item.word}
                          </th>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-300">
                            {item.accuracy}%{' '}
                            <span className="text-xs text-slate-400">
                              ({item.correct_count}/{item.correct_count + item.incorrect_count})
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {formatInterval(item.interval_days)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                            {Number(item.ease_factor).toFixed(2)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {formatNextReview(item.next_review_at)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </motion.div>
  )
}
