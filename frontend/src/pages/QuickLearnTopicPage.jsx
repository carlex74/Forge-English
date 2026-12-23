import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Circle,
  BookOpen,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Tag,
  Gauge,
  RotateCcw,
  PenLine,
  CornerDownRight,
  XCircle,
  Info,
  BookMarked,
  Headphones,
  PenTool,
  CheckSquare,
  Search,
} from 'lucide-react'
import {
  getTopicById,
  getTopicExercises,
  getAdjacentTopics,
  getTopicsByIds,
  getTopicLevelPosition,
  getTrackNavigation,
  CATEGORY_METADATA,
  PITFALL_KIND_METADATA,
} from '../core/services/curriculumService'
import { SentenceColorBreakdown } from '../components/quick-learn/SentenceColorBreakdown'
import { GlossaryDrawer } from '../components/quick-learn/GlossaryDrawer'
import {
  ROLE_COLOR_STYLES,
  ROLE_LABELS,
  ROLE_DEFAULT_COLORS,
} from '../core/utils/grammarRoles'
import { getAudioTtsUrl } from '../core/services/exerciseService'
import { useQuickLearnProgress } from '../core/hooks/useQuickLearnProgress'

const LEVEL_ACCENTS = {
  A1: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/30',
  A2: 'text-teal-700 dark:text-teal-400 bg-teal-500/12 border-teal-500/30',
  B1: 'text-blue-700 dark:text-blue-400 bg-blue-500/12 border-blue-500/30',
  B2: 'text-indigo-700 dark:text-indigo-400 bg-indigo-500/12 border-indigo-500/30',
  C1: 'text-purple-700 dark:text-purple-400 bg-purple-500/12 border-purple-500/30',
  C2: 'text-rose-700 dark:text-rose-400 bg-rose-500/12 border-rose-500/30',
}

const PITFALL_TONES = {
  rose: {
    badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    border: 'border-rose-500/60',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    border: 'border-amber-500/60',
  },
  blue: {
    badge: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
    border: 'border-blue-500/60',
  },
  purple: {
    badge: 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
    border: 'border-purple-500/60',
  },
  indigo: {
    badge: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-500/60',
  },
  teal: {
    badge: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
    border: 'border-teal-500/60',
  },
}

export const QuickLearnTopicPage = () => {
  const { topicId, subtopicId } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const activeId = subtopicId || topicId
  const trackId = searchParams.get('track') || null

  const [topic, setTopic] = useState(null)
  const [exercises, setExercises] = useState([])
  const [adjacent, setAdjacent] = useState({ prevTopic: null, nextTopic: null })
  const [trackNav, setTrackNav] = useState(null)
  const [prerequisites, setPrerequisites] = useState([])
  const [levelPos, setLevelPos] = useState(null)
  const [loadedKey, setLoadedKey] = useState(null)
  const currentLoadKey = `${activeId}:${trackId || ''}`
  const loading = loadedKey !== currentLoadKey

  // Controles pedagógicos interactivos
  const [activeSection, setActiveSection] = useState('teoria')
  const [activeRole, setActiveRole] = useState(null)
  const [hideTranslations, setHideTranslations] = useState(false)
  const [showRoleLabels, setShowRoleLabels] = useState(true)
  const [playbackRate, setPlaybackRate] = useState(1)

  // Estados de práctica activa
  const [revealedAnswers, setRevealedAnswers] = useState({})
  const [userAttempts, setUserAttempts] = useState({})

  // Audio Piper TTS
  const [playingAudioText, setPlayingAudioText] = useState(null)
  const audioRef = useRef(null)

  // Glosario contextual inline sin salir de la ficha
  const [glossaryOpen, setGlossaryOpen] = useState(false)

  // Progreso ligero local
  const {
    isTopicCompleted,
    toggleTopicCompleted,
    getExerciseStatus,
    setExerciseStatus,
    getPracticeDraft,
    setPracticeDraft,
  } = useQuickLearnProgress()

  useEffect(() => {
    let isMounted = true
    window.scrollTo({ top: 0, behavior: 'smooth' })

    Promise.all([
      getTopicById(activeId),
      getTopicExercises(activeId),
      getAdjacentTopics(activeId),
      getTopicLevelPosition(activeId),
      trackId ? getTrackNavigation(trackId, activeId) : Promise.resolve(null),
    ]).then(async ([topicData, exercisesData, adjacentData, posData, trackNavData]) => {
      const prereqList = topicData?.prerequisites?.length
        ? await getTopicsByIds(topicData.prerequisites)
        : []

      if (isMounted) {
        setTopic(topicData)
        setExercises(exercisesData)
        setAdjacent(adjacentData)
        setTrackNav(trackNavData)
        setPrerequisites(prereqList)
        setLevelPos(posData)
        setRevealedAnswers({})
        setUserAttempts({})
        setActiveRole(null)
        setActiveSection('teoria')
        setLoadedKey(currentLoadKey)
      }
    })

    return () => {
      isMounted = false
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [activeId, trackId, currentLoadKey])

  // Sincronizar velocidad si hay un audio sonando
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate
    }
  }, [playbackRate])

  // Secciones dinámicas para el índice lateral (TOC)
  const sections = useMemo(() => {
    if (!topic) return []
    const list = [{ id: 'teoria', label: 'Concepto y usos' }]
    const hasMeaningfulSignals =
      topic.signals &&
      topic.signals.length > 0 &&
      !(topic.signals.length === 1 && topic.signals[0].toLowerCase().includes('no depende'))
    if (topic.constructions || hasMeaningfulSignals) {
      list.push({ id: 'estructuras', label: 'Estructuras' })
    }
    if (topic.examples?.length > 0) {
      list.push({ id: 'ejemplos', label: 'Ejemplos' })
    }
    if (topic.pitfalls?.length > 0) {
      list.push({ id: 'contrastes', label: 'Contrastes' })
    }
    if (exercises.length > 0 || topic.practice_es) {
      list.push({ id: 'practica', label: 'Práctica activa' })
    }
    return list
  }, [topic, exercises.length])

  // Observar qué sección está visible para resaltar el índice lateral
  useEffect(() => {
    if (loading || sections.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible.length > 0) {
          setActiveSection(visible[0].target.id)
        }
      },
      { rootMargin: '-18% 0px -65% 0px', threshold: 0.01 }
    )

    sections.forEach(({ id }) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [loading, sections])

  // Roles únicos presentes en los ejemplos para construir la leyenda interactiva
  const exampleRoles = useMemo(() => {
    if (!topic?.examples) return []
    const seen = new Map()
    topic.examples.forEach((ex) => {
      ex.tokens?.forEach((tk) => {
        if (tk.role && tk.role !== 'punctuation' && !seen.has(tk.role)) {
          seen.set(tk.role, tk.color || ROLE_DEFAULT_COLORS[tk.role] || 'slate')
        }
      })
    })
    return Array.from(seen.entries()).map(([role, color]) => ({
      role,
      color,
      label: ROLE_LABELS[role] || role,
    }))
  }, [topic])

  // Deduplicación entre summary_es y theory_es[0]
  const { leadParagraph, bodyParagraphs } = useMemo(() => {
    if (!topic) return { leadParagraph: '', bodyParagraphs: [] }
    const theory = topic.theory_es || []
    const summary = (topic.summary_es || '').trim()
    if (theory.length === 0) {
      return { leadParagraph: summary, bodyParagraphs: [] }
    }
    const firstMatchesSummary =
      summary && theory[0].trim().toLowerCase() === summary.toLowerCase()
    return {
      leadParagraph: firstMatchesSummary ? theory[0] : summary || theory[0],
      bodyParagraphs: firstMatchesSummary ? theory.slice(1) : summary ? theory : theory.slice(1),
    }
  }, [topic])

  const handlePlayAudio = (text) => {
    if (!text) return
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }

    if (playingAudioText === text) {
      setPlayingAudioText(null)
      return
    }

    setPlayingAudioText(text)
    const url = getAudioTtsUrl(text)
    const audio = new Audio(url)
    audio.playbackRate = playbackRate
    audio.onended = () => setPlayingAudioText(null)
    audio.onerror = () => setPlayingAudioText(null)
    audioRef.current = audio
    audio.play().catch(() => setPlayingAudioText(null))
  }

  const toggleRevealAnswer = (exerciseId) => {
    setRevealedAnswers((prev) => ({
      ...prev,
      [exerciseId]: !prev[exerciseId],
    }))
  }

  const scrollToSection = (id) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setActiveSection(id)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 max-w-xl text-center">
        <Sparkles className="w-10 h-10 text-amber-500 animate-spin mb-4" />
        <p className="text-base font-semibold text-slate-700 dark:text-slate-300">
          Cargando ficha curricular...
        </p>
      </div>
    )
  }

  if (!topic) {
    return (
      <div className="flex flex-col items-center justify-center p-12 max-w-xl text-center">
        <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">
          Tópico no encontrado
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          El tema solicitado no existe o su identificador ha cambiado.
        </p>
        <button
          type="button"
          onClick={() => navigate('/quick-learn')}
          className="px-5 py-2.5 rounded-xl bg-amber-500 text-white font-semibold text-sm hover:bg-amber-600 transition-colors cursor-pointer"
        >
          Volver a Quick Learn
        </button>
      </div>
    )
  }

  const catMeta = CATEGORY_METADATA[topic.category] || {
    label: topic.category,
    color: 'amber',
  }
  const completed = isTopicCompleted(topic.id)
  const masteredExercisesCount = exercises.filter(
    (ex) => getExerciseStatus(ex.id) === 'mastered'
  ).length
  const practiceDraft = getPracticeDraft(topic.id)

  const hasNonTrivialSignals =
    topic.signals &&
    topic.signals.length > 0 &&
    !(topic.signals.length === 1 && topic.signals[0].toLowerCase().includes('no depende'))

  // Extrae un término inglés limpio de una señal para enlazar al Word Explorer
  const extractDictionaryTerm = (signal) => {
    if (!signal) return null
    const cleaned = signal
      .replace(/\(.*?\)/g, '')
      .replace(/\/.*?\//g, '')
      .split(/[·+/,?]/)[0]
      .trim()
    if (!cleaned || cleaned.length < 2 || !/^[a-zA-Z\s'-]+$/.test(cleaned)) return null
    return cleaned.split(/\s+/)[0].toLowerCase()
  }

  const recommendedDifficulty = ['A1', 'A2'].includes(topic.level) ? 'sencilla' : 'dificil'
  const navPrev = trackNav ? trackNav.prevTopic : adjacent.prevTopic
  const navNext = trackNav ? trackNav.nextTopic : adjacent.nextTopic
  const buildTopicUrl = (id) =>
    trackNav ? `/quick-learn/${id}?track=${encodeURIComponent(trackNav.track.id)}` : `/quick-learn/${id}`
  const trackCompletedCount = trackNav
    ? trackNav.track.topicIds.filter((id) => isTopicCompleted(id)).length
    : 0

  return (
    <div className="flex-1 w-full max-w-5xl px-4 sm:px-6 pt-2 pb-16 text-left">
      {/* ================= BARRA SUPERIOR COMPACTA ================= */}
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-8 border-b border-slate-200/80 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/quick-learn')}
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Quick Learn</span>
          </button>
          {trackNav ? (
            <>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <button
                type="button"
                onClick={() => navigate(`/quick-learn?track=${encodeURIComponent(trackNav.track.id)}`)}
                className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
              >
                Ruta: {trackNav.track.title}
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500 dark:text-slate-400 font-mono">
                Paso {trackNav.step}/{trackNav.totalSteps}
              </span>
            </>
          ) : (
            <>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span>{topic.level}</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span>{catMeta.label}</span>
              {levelPos && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-400 dark:text-slate-500">
                    Tema {levelPos.position} de {levelPos.totalInLevel} en {levelPos.level}
                  </span>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setGlossaryOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
          >
            <BookMarked size={14} />
            <span>Glosario</span>
          </button>

          <button
            type="button"
            onClick={() => toggleTopicCompleted(topic.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              completed
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400'
            }`}
          >
            {completed ? <CheckCircle2 size={14} /> : <Circle size={14} />}
            <span>{completed ? 'Estudiado' : 'Marcar como estudiado'}</span>
          </button>
        </div>
      </nav>

      {/* ================= LAYOUT EDITORIAL DE 2 COLUMNAS ================= */}
      <div className="flex flex-col lg:flex-row items-start gap-12">
        {/* COLUMNA PRINCIPAL DE LECTURA Y ESTUDIO */}
        <article className="w-full min-w-0 flex-1 space-y-12">
          {/* ---------- HERO ABIERTO (SIN CARD PESADA) ---------- */}
          <header className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span
                className={`font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                  LEVEL_ACCENTS[topic.level] || LEVEL_ACCENTS.A1
                }`}
              >
                Nivel {topic.level}
              </span>
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                {catMeta.label}
              </span>
              {topic.estimated_reading_minutes && (
                <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 ml-auto">
                  <Clock size={13} />
                  <span>~{topic.estimated_reading_minutes} min</span>
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
                {topic.title_en}
              </h1>
              <p className="text-lg font-semibold text-amber-600 dark:text-amber-400 text-balance">
                {topic.title_es}
              </p>
            </div>

            {/* Prerrequisitos clickeables si existen */}
            {prerequisites.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium">Conviene ver antes:</span>
                {prerequisites.map((pre) => (
                  <button
                    key={pre.id}
                    type="button"
                    onClick={() => navigate(`/quick-learn/${pre.id}`)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer font-medium"
                  >
                    <span>{pre.title_en}</span>
                    <span className="text-[0.6875rem] opacity-70">({pre.level})</span>
                  </button>
                ))}
              </div>
            )}

            {/* Fórmula clave: único bloque focal destacado arriba */}
            {topic.formula && (
              <div className="mt-4 pl-4 pr-4 py-3.5 rounded-r-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border-l-3 border-amber-500">
                <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
                  Regla clave
                </span>
                <p className="font-mono font-semibold text-sm sm:text-base text-slate-900 dark:text-amber-100 leading-relaxed break-words">
                  {topic.formula}
                </p>
              </div>
            )}

            {/* Navegación rápida en móvil/tablet */}
            <div className="flex lg:hidden flex-wrap items-center gap-1.5 pt-2">
              {sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    activeSection === sec.id
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </header>

          {/* ---------- SECCIÓN 1: CONCEPTO Y USOS (LECTURA EDITORIAL LIMPIA) ---------- */}
          <section id="teoria" className="scroll-mt-24 space-y-6">
            <div className="space-y-4 max-w-[65ch]">
              {leadParagraph && (
                <p className="text-base sm:text-[1.0625rem] font-medium text-slate-800 dark:text-slate-100 leading-relaxed text-pretty">
                  {leadParagraph}
                </p>
              )}

              {bodyParagraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-[0.95rem] text-slate-600 dark:text-slate-300 leading-7 text-pretty"
                >
                  {paragraph}
                </p>
              ))}
            </div>

            {/* Usos cotidianos: franja ligera con acento lateral en vez de otra card */}
            {topic.uses_es && topic.uses_es.length > 0 && (
              <div className="pt-2 pl-4 border-l-2 border-emerald-500/70 space-y-2.5 max-w-[65ch]">
                <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  ¿Cuándo se utiliza?
                </h2>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {topic.uses_es.map((useCase, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-pretty">{useCase}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* ---------- SECCIÓN 2: ESTRUCTURAS Y SEÑALES (TABLA LIMPIA, SIN 3 CARDS) ---------- */}
          {(topic.constructions || hasNonTrivialSignals) && (
            <section
              id="estructuras"
              className="scroll-mt-24 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-6"
            >
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Estructuras y señales
              </h2>

              {topic.constructions && (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-y border-slate-200/80 dark:border-slate-800/80">
                  {[
                    {
                      key: 'affirmative',
                      symbol: '+',
                      label: 'Afirmativa',
                      value: topic.constructions.affirmative,
                      badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                    },
                    {
                      key: 'negative',
                      symbol: '−',
                      label: 'Negativa',
                      value: topic.constructions.negative,
                      badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
                    },
                    {
                      key: 'question',
                      symbol: '?',
                      label: 'Pregunta',
                      value: topic.constructions.question,
                      badgeClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
                    },
                  ].map((row) => (
                    <div
                      key={row.key}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6"
                    >
                      <div className="sm:w-32 shrink-0 flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-md font-mono font-bold text-xs ${row.badgeClass}`}
                        >
                          {row.symbol}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {row.label}
                        </span>
                      </div>
                      <p className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed break-words">
                        {row.value}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {hasNonTrivialSignals && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                    Señales frecuentes:
                  </span>
                  {topic.signals.map((signal, idx) => {
                    const dictWord = extractDictionaryTerm(signal)
                    return dictWord ? (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => navigate(`/dictionary?search=${encodeURIComponent(dictWord)}`)}
                        title={`Buscar "${dictWord}" en Word Explorer`}
                        className="group inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300 font-mono text-xs font-medium transition-colors cursor-pointer"
                      >
                        <span>{signal}</span>
                        <Search
                          size={11}
                          className="opacity-40 group-hover:opacity-100 transition-opacity"
                        />
                      </button>
                    ) : (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-mono text-xs font-medium"
                      >
                        {signal}
                      </span>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* ---------- SECCIÓN 3: EJEMPLOS CON DESGLOSE INTERACTIVO ---------- */}
          {topic.examples && topic.examples.length > 0 && (
            <section
              id="ejemplos"
              className="scroll-mt-24 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Ejemplos en contexto
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Haz clic en un rol para resaltarlo o escucha la pronunciación con Piper TTS.
                  </p>
                </div>

                {/* Controles de estudio compactos */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlaybackRate((r) => (r === 1 ? 0.75 : 1))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      playbackRate === 0.75
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Alternar velocidad de audio (1.0x / 0.75x)"
                  >
                    <Gauge size={13} />
                    <span>{playbackRate === 1 ? '1.0x' : '0.75x'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHideTranslations((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      hideTranslations
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Ocultar traducciones para practicar comprensión"
                  >
                    {hideTranslations ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{hideTranslations ? 'Español oculto' : 'Ocultar español'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowRoleLabels((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      showRoleLabels
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                        : 'bg-slate-100/60 dark:bg-slate-900 text-slate-400 dark:text-slate-500'
                    }`}
                    title="Mostrar u ocultar etiquetas gramaticales bajo las palabras"
                  >
                    <Tag size={13} />
                    <span>Etiquetas</span>
                  </button>
                </div>
              </div>

              {/* Leyenda interactiva de roles sintácticos */}
              {exampleRoles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {exampleRoles.map(({ role, color, label }) => {
                    const style = ROLE_COLOR_STYLES[color] || ROLE_COLOR_STYLES.slate
                    const isActive = activeRole === role
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setActiveRole(isActive ? null : role)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          isActive
                            ? `${style.chip} ring-1 ring-current`
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                        <span>{label}</span>
                      </button>
                    )
                  })}
                  {activeRole && (
                    <button
                      type="button"
                      onClick={() => setActiveRole(null)}
                      className="text-xs font-medium text-slate-400 hover:text-amber-500 px-1.5 cursor-pointer"
                    >
                      Limpiar filtro
                    </button>
                  )}
                </div>
              )}

              {/* Lista editorial limpia de ejemplos (divisores sutiles, sin cards) */}
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {topic.examples.map((example, idx) => (
                  <SentenceColorBreakdown
                    key={idx}
                    sentence={example}
                    onPlayAudio={handlePlayAudio}
                    isPlaying={playingAudioText === example.en}
                    showLabel={showRoleLabels}
                    hideTranslation={hideTranslations}
                    activeRole={activeRole}
                    onRoleSelect={setActiveRole}
                    variant="editorial"
                  />
                ))}
              </div>
            </section>
          )}

          {/* ---------- SECCIÓN 4: CONTRASTES Y ERRORES HABITUALES ---------- */}
          {topic.pitfalls && topic.pitfalls.length > 0 && (
            <section
              id="contrastes"
              className="scroll-mt-24 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Contrastes clave y errores frecuentes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Compara la forma problemática o menos natural con la opción estándar en este contexto.
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {topic.pitfalls.map((pitfall, idx) => {
                  const kindMeta = PITFALL_KIND_METADATA[pitfall.kind] || {
                    label: 'Contraste de uso',
                    isError: false,
                    tone: 'amber',
                  }
                  const toneStyle = PITFALL_TONES[kindMeta.tone] || PITFALL_TONES.amber

                  return (
                    <div
                      key={idx}
                      className="py-5 first:pt-1 last:pb-1 space-y-3"
                    >
                      {/* Frase de contraste / error */}
                      <div className={`pl-4 border-l-2 ${toneStyle.border} space-y-3`}>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold shrink-0 ${toneStyle.badge}`}
                          >
                            {kindMeta.isError ? <XCircle size={12} /> : <Info size={12} />}
                            <span>{kindMeta.label}</span>
                          </span>
                          <span
                            className={`font-mono text-sm sm:text-[0.95rem] ${
                              kindMeta.isError
                                ? 'line-through decoration-rose-400/70 text-slate-500 dark:text-slate-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {pitfall.incorrect}
                          </span>
                        </div>

                        {/* Forma estándar */}
                        {pitfall.correct && (
                          <div className="flex items-start gap-2.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0 mt-1.5">
                              <CornerDownRight size={12} />
                              <span>Estándar</span>
                            </span>
                            <div className="flex-1 min-w-0">
                              <SentenceColorBreakdown
                                sentence={pitfall.correct}
                                onPlayAudio={handlePlayAudio}
                                isPlaying={playingAudioText === pitfall.correct.en}
                                showLabel={showRoleLabels}
                                hideTranslation={hideTranslations}
                                activeRole={activeRole}
                                onRoleSelect={setActiveRole}
                                variant="compact"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Explicación pedagógica sin caja anidada */}
                      {pitfall.explanation_es && (
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed pl-4 max-w-[65ch] text-pretty">
                          {pitfall.explanation_es}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* ---------- SECCIÓN 5: PRÁCTICA ACTIVA (ACTIVE RECALL + TRANSFERENCIA) ---------- */}
          {(exercises.length > 0 || topic.practice_es) && (
            <section
              id="practica"
              className="scroll-mt-24 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Práctica activa
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Piensa o escribe tu respuesta antes de revelar el modelo. Puede haber más de una forma válida.
                  </p>
                </div>
                {exercises.length > 0 && (
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {masteredExercisesCount}/{exercises.length} dominados
                  </span>
                )}
              </div>

              {/* Actividades rápidas de repaso (superficie plana única, sin anidamiento) */}
              {exercises.length > 0 && (
                <div className="space-y-4">
                  {exercises.map((ex, idx) => {
                    const isRevealed = Boolean(revealedAnswers[ex.id])
                    const attempt = userAttempts[ex.id] || ''
                    const checkStatus = getExerciseStatus(ex.id)

                    return (
                      <div
                        key={ex.id}
                        className="p-5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                            <span className="text-amber-600 dark:text-amber-400 mr-1.5 font-mono">
                              0{idx + 1}.
                            </span>
                            {ex.prompt_es}
                          </p>
                          {checkStatus && (
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-md text-xs font-semibold ${
                                checkStatus === 'mastered'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {checkStatus === 'mastered' ? 'Dominado' : 'Repasar'}
                            </span>
                          )}
                        </div>

                        {/* Frase estímulo */}
                        <p className="font-mono text-sm text-slate-700 dark:text-slate-200 pl-3 border-l-2 border-slate-300 dark:border-slate-700">
                          {ex.input}
                        </p>

                        {/* Campo opcional de Active Recall */}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={attempt}
                            onChange={(e) =>
                              setUserAttempts((prev) => ({ ...prev, [ex.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !isRevealed) {
                                toggleRevealAnswer(ex.id)
                              }
                            }}
                            placeholder="Escribe tu intento aquí (opcional) y pulsa Enter..."
                            className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                          />
                          <button
                            type="button"
                            onClick={() => toggleRevealAnswer(ex.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                          >
                            {isRevealed ? (
                              <>
                                <ChevronUp size={14} />
                                <span>Ocultar modelo</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown size={14} />
                                <span>Ver respuesta modelo</span>
                              </>
                            )}
                          </button>
                        </div>

                        <AnimatePresence>
                          {isRevealed && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="pt-3 mt-1 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                                {ex.model_answer && (
                                  <div>
                                    <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                      Respuesta sugerida
                                    </span>
                                    <SentenceColorBreakdown
                                      sentence={ex.model_answer}
                                      onPlayAudio={handlePlayAudio}
                                      isPlaying={playingAudioText === ex.model_answer.en}
                                      showLabel={showRoleLabels}
                                      variant="compact"
                                    />
                                  </div>
                                )}

                                {ex.feedback_es && (
                                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[65ch]">
                                    {ex.feedback_es}
                                  </p>
                                )}

                                {/* Autoevaluación rápida */}
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    ¿Cómo te fue?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExerciseStatus(ex.id, 'mastered')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                      checkStatus === 'mastered'
                                        ? 'bg-emerald-500 text-white'
                                        : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                    }`}
                                  >
                                    <CheckCircle2 size={13} />
                                    <span>Lo tenía claro</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExerciseStatus(ex.id, 'review')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                      checkStatus === 'review'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
                                    }`}
                                  >
                                    <RotateCcw size={13} />
                                    <span>Repasar luego</span>
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Tarea de transferencia personal con mini-cuaderno persistente */}
              {topic.practice_es && (
                <div className="pl-4 border-l-2 border-amber-500 space-y-3 pt-1">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <PenLine size={14} />
                    <span>Transferencia personal</span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed max-w-[65ch] text-pretty">
                    {topic.practice_es}
                  </p>
                  <div className="max-w-2xl">
                    <textarea
                      rows={3}
                      value={practiceDraft}
                      onChange={(e) => setPracticeDraft(topic.id, e.target.value)}
                      placeholder="Escribe aquí tus propias frases aplicando esta regla (se guardan automáticamente en este navegador)..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed resize-y"
                    />
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ---------- CIERRE: COMPLETAR TEMA, PUENTE A PRÁCTICA Y NAVEGACIÓN ---------- */}
          <footer className="pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/70">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {completed ? '¡Ficha marcada como estudiada!' : '¿Terminaste de repasar este tema?'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Guarda tu progreso en Quick Learn o pasa directamente a entrenar con ejercicios reales.
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleTopicCompleted(topic.id)}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  completed
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'bg-amber-500 text-white hover:bg-amber-600'
                }`}
              >
                <CheckCircle2 size={15} />
                <span>{completed ? 'Estudiado' : 'Marcar como estudiado'}</span>
              </button>
            </div>

            {/* Puente directo a práctica activa y Word Explorer */}
            <div className="space-y-2.5">
              <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Pasa a la práctica · Dificultad sugerida para {topic.level}:{' '}
                {recommendedDifficulty === 'sencilla' ? 'Sencilla' : 'Difícil'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/exercise/${recommendedDifficulty}/fill`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-500/70 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                >
                  <PenTool size={13} />
                  <span>Practicar escritura</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/exercise/${recommendedDifficulty}/listen`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500/70 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  <Headphones size={13} />
                  <span>Entrenar Listening</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/exercise/${recommendedDifficulty}/choice`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-500/70 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  <CheckSquare size={13} />
                  <span>Múltiple opción</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/dictionary?level=${topic.level}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <BookOpen size={13} />
                  <span>Vocabulario {topic.level} en Word Explorer</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {navPrev ? (
                <button
                  type="button"
                  onClick={() => navigate(buildTopicUrl(navPrev.id))}
                  className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-500/70 transition-colors cursor-pointer group text-left"
                >
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-amber-500 shrink-0 transition-transform group-hover:-translate-x-0.5" />
                  <div className="min-w-0">
                    <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400">
                      {trackNav ? `Paso ${trackNav.step - 1} de la ruta` : `Anterior · ${navPrev.level}`}
                    </span>
                    <span className="block text-sm font-bold text-slate-800 dark:text-slate-200 group-hover:text-amber-500 truncate">
                      {navPrev.title_en}
                    </span>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {navNext ? (
                <button
                  type="button"
                  onClick={() => navigate(buildTopicUrl(navNext.id))}
                  className="flex items-center justify-end gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-500/70 transition-colors cursor-pointer group text-right"
                >
                  <div className="min-w-0">
                    <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400">
                      {trackNav ? `Paso ${trackNav.step + 1} de la ruta` : `Siguiente · ${navNext.level}`}
                    </span>
                    <span className="block text-sm font-bold text-slate-800 dark:text-slate-200 group-hover:text-amber-500 truncate">
                      {navNext.title_en}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-500 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                <div />
              )}
            </div>
          </footer>
        </article>

        {/* ================= ÍNDICE LATERAL STICKY (SOLO ESCRITORIO) ================= */}
        <aside className="hidden lg:block w-56 shrink-0 sticky top-24 space-y-6">
          {trackNav && (
            <div className="pb-5 border-b border-slate-200/80 dark:border-slate-800/80 space-y-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  navigate(`/quick-learn?track=${encodeURIComponent(trackNav.track.id)}`)
                }
                className="block text-left font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {trackNav.track.title}
              </button>
              <div className="flex items-center justify-between text-[0.6875rem] text-slate-500 dark:text-slate-400">
                <span>
                  Paso {trackNav.step} de {trackNav.totalSteps}
                </span>
                <span className="font-mono">
                  {trackCompletedCount}/{trackNav.totalSteps}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.round((trackCompletedCount / trackNav.totalSteps) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <nav aria-label="Índice de la ficha" className="space-y-2">
            <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2">
              En esta ficha
            </span>
            <ul className="space-y-0.5 border-l border-slate-200 dark:border-slate-800">
              {sections.map((sec) => {
                const isActive = activeSection === sec.id
                return (
                  <li key={sec.id}>
                    <button
                      type="button"
                      onClick={() => scrollToSection(sec.id)}
                      className={`w-full text-left pl-3.5 pr-2 py-1.5 text-xs font-medium -ml-px border-l-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-semibold'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {sec.label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          {/* Atajos de estudio rápidos */}
          <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3 text-xs">
            <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Modo de estudio
            </span>

            <button
              type="button"
              onClick={() => setHideTranslations((v) => !v)}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                {hideTranslations ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>Ocultar español</span>
              </span>
              <span
                className={`text-[0.6875rem] font-bold ${
                  hideTranslations ? 'text-amber-500' : 'text-slate-400'
                }`}
              >
                {hideTranslations ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPlaybackRate((r) => (r === 1 ? 0.75 : 1))}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Gauge size={14} />
                <span>Audio TTS</span>
              </span>
              <span className="text-[0.6875rem] font-bold text-amber-600 dark:text-amber-400">
                {playbackRate === 1 ? '1.0x' : '0.75x'}
              </span>
            </button>

            {exercises.length > 0 && (
              <div className="px-2.5 pt-2 text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Repasos</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {masteredExercisesCount}/{exercises.length}
                </span>
              </div>
            )}
          </div>

          {/* Acceso rápido al Centro de Referencia */}
          <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1.5 text-xs">
            <span className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2 mb-2">
              <BookMarked size={12} />
              <span>Referencia rápida</span>
            </span>
            <button
              type="button"
              onClick={() => setGlossaryOpen(true)}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-amber-600 dark:hover:text-amber-400 font-medium transition-colors cursor-pointer"
            >
              Glosario inline (sin salir)
            </button>
            {[
              { tab: 'tenses', label: 'Mapa de 12 Tiempos' },
              { tab: 'irregulars', label: '94 Verbos Irregulares' },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => navigate(`/quick-learn/reference?tab=${item.tab}`)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-amber-600 dark:hover:text-amber-400 font-medium transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </aside>
      </div>

      {/* Glosario gramatical deslizable inline */}
      <GlossaryDrawer isOpen={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  )
}
