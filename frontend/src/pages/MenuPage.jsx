import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Headphones,
  PenTool,
  CheckSquare,
  BookOpen,
  Sparkles,
  Brain,
  BarChart3,
  Flame,
} from 'lucide-react'
import { fetchSrsStats } from '../core/services/srsService'

export const MenuPage = () => {
  const navigate = useNavigate()

  const { data: srsStats } = useQuery({
    queryKey: ['srs-stats', 7],
    queryFn: () => fetchSrsStats(7),
    staleTime: 30 * 1000,
    retry: 1,
  })

  const startExercise = (diff, mode) => {
    navigate(`/exercise/${diff}/${mode}`)
  }

  const dueToday = srsStats?.kpis?.due_today ?? 0
  const currentStreak = srsStats?.kpis?.current_streak_days ?? 0
  const trackedWords = srsStats?.kpis?.total_tracked_words ?? 0

  return (
    <motion.div
      key="menu"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="flex flex-col items-center max-w-4xl w-full px-4 pb-8"
    >
      <div className="text-center mb-6">
        <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tight mb-3">
          FORGE <span className="text-primary">ENGLISH</span>
        </h1>
        <p className="text-base md:text-lg text-slate-600 dark:text-slate-400 font-medium max-w-xl mx-auto">
          Entrena tu inglés con ejercicios generados por NLP, audio neuronal y repetición espaciada
        </p>
      </div>

      {/* ================= BANNER REPASO INTELIGENTE (FASE 5 - SRS) ================= */}
      <div className="w-full mb-6 p-5 rounded-3xl bg-gradient-to-r from-violet-600/10 via-indigo-600/10 to-primary/10 dark:from-violet-500/15 dark:via-indigo-500/15 dark:to-primary/15 border-2 border-violet-300/80 dark:border-violet-800/70 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 rounded-2xl bg-violet-600 text-white shadow-sm shrink-0">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white">
                Repaso Inteligente (SRS)
              </h2>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-600 text-white">
                {dueToday > 0 ? `${dueToday} pendientes hoy` : 'Al día'}
              </span>
              {currentStreak > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  <Flame size={11} />
                  {currentStreak}d racha
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {dueToday > 0
                ? 'Prioriza automáticamente tus palabras vencidas y difíciles en nuevas oraciones contextuales.'
                : trackedWords > 0
                  ? `Tenés ${trackedWords} palabras en seguimiento SM-2. Podés practicar nuevas palabras para expandir tu memoria.`
                  : 'Comenzá a practicar para activar el algoritmo SM-2 que programa tus repasos en el momento óptimo.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => startExercise('srs', 'fill')}
            className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-xs transition-all active:scale-98 flex items-center gap-1.5"
          >
            <PenTool size={14} />
            <span>Escribir</span>
          </button>
          <button
            type="button"
            onClick={() => startExercise('srs', 'choice')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 hover:border-violet-500 text-slate-800 dark:text-slate-100 font-bold text-xs transition-all active:scale-98 flex items-center gap-1.5"
          >
            <CheckSquare size={14} />
            <span>Opciones</span>
          </button>
          <button
            type="button"
            onClick={() => startExercise('srs', 'listen')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 hover:border-violet-500 text-slate-800 dark:text-slate-100 font-bold text-xs transition-all active:scale-98 flex items-center gap-1.5"
          >
            <Headphones size={14} />
            <span>Listening</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
        {/* Modalidad 1: Escuchar / Listening (FASE 3) */}
        <div className="flex flex-col gap-3 p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-200 dark:border-indigo-900/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-3 right-3">
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500 text-white shadow-xs">
              Neural Audio
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-indigo-600 dark:text-indigo-400 mb-1">
            <div className="p-2.5 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Listening</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Escucha y completa</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Entrena el oído con pronunciación humana de Piper TTS y escribe la palabra que falta.
          </p>

          <div className="flex flex-col gap-2 mt-auto">
            <button
              onClick={() => startExercise('sencilla', 'listen')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-all active:scale-98 text-left flex justify-between items-center"
            >
              <span>Sencilla (Aleatoria)</span>
              <span className="text-[10px] opacity-70">A1 - B1</span>
            </button>
            <button
              onClick={() => startExercise('dificil', 'listen')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-xs active:scale-98 text-left flex justify-between items-center"
            >
              <span>Difícil (Palabra clave)</span>
              <span className="text-[10px] opacity-90">B2 - C2</span>
            </button>
          </div>
        </div>

        {/* Modalidad 2: Escribir (Fill in the Blank) */}
        <div className="flex flex-col gap-3 p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2.5 text-primary mb-1">
            <div className="p-2.5 rounded-2xl bg-primary/10 dark:bg-primary/20">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Escribir</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Rellenar huecos</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Lee la oración con la palabra oculta y deduce la respuesta según el contexto sintáctico.
          </p>

          <div className="flex flex-col gap-2 mt-auto">
            <button
              onClick={() => startExercise('sencilla', 'fill')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-98 text-left flex justify-between items-center"
            >
              <span>Sencilla</span>
              <span className="text-[10px] text-slate-400">Palabra al azar</span>
            </button>
            <button
              onClick={() => startExercise('dificil', 'fill')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-primary text-white hover:bg-primary-hover transition-all shadow-xs active:scale-98 text-left flex justify-between items-center"
            >
              <span>Difícil</span>
              <span className="text-[10px] opacity-90">Palabra más rara</span>
            </button>
          </div>
        </div>

        {/* Modalidad 3: Múltiple Opción */}
        <div className="flex flex-col gap-3 p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 mb-1">
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Opciones</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Múltiple elección</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Elige la opción correcta entre distractores inteligentes generados por vectores spaCy.
          </p>

          <div className="flex flex-col gap-2 mt-auto">
            <button
              onClick={() => startExercise('sencilla', 'choice')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-98 text-left flex justify-between items-center"
            >
              <span>Sencilla</span>
              <span className="text-[10px] text-slate-400">Palabra al azar</span>
            </button>
            <button
              onClick={() => startExercise('dificil', 'choice')}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-xs active:scale-98 text-left flex justify-between items-center"
            >
              <span>Difícil</span>
              <span className="text-[10px] opacity-90">Distractores cercanos</span>
            </button>
          </div>
        </div>
      </div>

      {/* Accesos a Hubs de Aprendizaje: Estadísticas, Quick Learn & Diccionario */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full mt-6">
        {/* Hub 1: Estadísticas y SRS (Fase 5) */}
        <button
          onClick={() => navigate('/stats')}
          className="bg-violet-500/5 dark:bg-violet-500/10 border-2 border-violet-300/80 dark:border-violet-800/60 p-4 rounded-3xl shadow-xs hover:border-violet-500 hover:bg-violet-500/10 transition-all group flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-black text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors block truncate">
                Estadísticas SRS
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                Rachas, curva de retención y pronóstico de repasos.
              </span>
            </div>
          </div>
          <span className="text-xs font-bold text-violet-600 dark:text-violet-400 shrink-0">→</span>
        </button>

        {/* Hub 2: Quick Learn (Fase 4) */}
        <button
          onClick={() => navigate('/quick-learn')}
          className="bg-amber-500/5 dark:bg-amber-500/10 border-2 border-amber-300/80 dark:border-amber-700/60 p-4 rounded-3xl shadow-xs hover:border-amber-500 hover:bg-amber-500/10 transition-all group flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-black text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors block truncate">
                Quick Learn
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                112 fichas curriculares A1–C2 con desglose cromático y audio.
              </span>
            </div>
          </div>
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">→</span>
        </button>

        {/* Hub 3: Diccionario Master Data */}
        <button
          onClick={() => navigate('/dictionary')}
          className="bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-200 dark:border-slate-800 p-4 rounded-3xl shadow-xs hover:border-primary hover:bg-primary/5 transition-all group flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-primary/10 text-primary shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-black text-slate-900 dark:text-white group-hover:text-primary transition-colors block truncate">
                Word Explorer
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                Filtra +1M palabras por CEFR, sintaxis, temas y frecuencia.
              </span>
            </div>
          </div>
          <span className="text-xs font-bold text-primary shrink-0">→</span>
        </button>
      </div>
    </motion.div>
  )
}
