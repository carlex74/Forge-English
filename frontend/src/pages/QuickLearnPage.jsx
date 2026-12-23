import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Sparkles,
  Search,
  X,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  Circle,
  List,
  LayoutGrid,
  Clock,
  BookMarked,
  Compass,
  Play,
} from 'lucide-react'
import {
  getAllTopics,
  CATEGORY_METADATA,
  CATEGORY_GROUPS,
  LEVEL_METADATA,
  STUDY_TRACKS,
} from '../core/services/curriculumService'
import { useQuickLearnProgress } from '../core/hooks/useQuickLearnProgress'

const LEVEL_BADGE_STYLES = {
  A1: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  A2: 'bg-teal-500/12 text-teal-700 dark:text-teal-400 border-teal-500/30',
  B1: 'bg-blue-500/12 text-blue-700 dark:text-blue-400 border-blue-500/30',
  B2: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-400 border-indigo-500/30',
  C1: 'bg-purple-500/12 text-purple-700 dark:text-purple-400 border-purple-500/30',
  C2: 'bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/30',
}

export const QuickLearnPage = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [allTopics, setAllTopics] = useState([])
  const [loading, setLoading] = useState(true)

  // Ruta guiada activa (sincronizada con ?track=)
  const activeTrackId = searchParams.get('track') || null
  const activeTrack = useMemo(
    () => STUDY_TRACKS.find((tr) => tr.id === activeTrackId) || null,
    [activeTrackId]
  )

  // Filtros compactos de 2 niveles
  const [selectedLevel, setSelectedLevel] = useState('all')
  const [selectedGroup, setSelectedGroup] = useState('all')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'pending' | 'completed'
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState('path') // 'path' (editorial list) | 'grid' (compact cards)

  const { isTopicCompleted, toggleTopicCompleted, completedCount } = useQuickLearnProgress()

  useEffect(() => {
    let isMounted = true
    getAllTopics().then((topics) => {
      if (isMounted) {
        setAllTopics(topics)
        setLoading(false)
      }
    })
    return () => {
      isMounted = false
    }
  }, [])

  // Conteos por nivel
  const levelCounts = useMemo(() => {
    const counts = { all: allTopics.length }
    allTopics.forEach((t) => {
      counts[t.level] = (counts[t.level] || 0) + 1
    })
    return counts
  }, [allTopics])

  // Conteos por subcategoría (filtrados por el nivel activo para mayor precisión)
  const categoryCounts = useMemo(() => {
    const counts = {}
    allTopics.forEach((t) => {
      if (selectedLevel === 'all' || t.level === selectedLevel) {
        counts[t.category] = (counts[t.category] || 0) + 1
      }
    })
    return counts
  }, [allTopics, selectedLevel])

  // Conteos por macro-grupo
  const groupCounts = useMemo(() => {
    const counts = { all: 0 }
    CATEGORY_GROUPS.forEach((group) => {
      if (group.id === 'all') return
      counts[group.id] = group.categories.reduce(
        (sum, cat) => sum + (categoryCounts[cat] || 0),
        0
      )
    })
    counts.all = Object.values(categoryCounts).reduce((a, b) => a + b, 0)
    return counts
  }, [categoryCounts])

  const activeGroupObj = useMemo(
    () => CATEGORY_GROUPS.find((g) => g.id === selectedGroup) || CATEGORY_GROUPS[0],
    [selectedGroup]
  )

  // Subcategorías visibles solo cuando se elige un macro-grupo específico
  const subCategories = useMemo(() => {
    if (selectedGroup === 'all') return []
    return activeGroupObj.categories.filter((cat) => (categoryCounts[cat] || 0) > 0)
  }, [selectedGroup, activeGroupObj, categoryCounts])

  const handleSelectGroup = (groupId) => {
    setSelectedGroup(groupId)
    setSelectedCategory('all')
  }

  const handleSelectTrack = (trackId) => {
    if (!trackId || trackId === activeTrackId) {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ track: trackId }, { replace: true })
      setSelectedLevel('all')
      setSelectedGroup('all')
      setSelectedCategory('all')
      setStatusFilter('all')
      setSearchQuery('')
    }
  }

  // Filtrado reactivo (si hay ruta guiada activa, respeta exactamente el orden curado de la ruta)
  const filteredTopics = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const baseList = activeTrack
      ? activeTrack.topicIds
          .map((id) => allTopics.find((t) => t.id === id))
          .filter(Boolean)
      : allTopics

    return baseList.filter((topic) => {
      if (!activeTrack && selectedLevel !== 'all' && topic.level !== selectedLevel) return false

      if (!activeTrack) {
        if (selectedCategory !== 'all') {
          if (topic.category !== selectedCategory) return false
        } else if (selectedGroup !== 'all') {
          if (!activeGroupObj.categories.includes(topic.category)) return false
        }
      }

      if (statusFilter === 'completed' && !isTopicCompleted(topic.id)) return false
      if (statusFilter === 'pending' && isTopicCompleted(topic.id)) return false

      if (!query) return true

      return (
        topic.title_en?.toLowerCase().includes(query) ||
        topic.title_es?.toLowerCase().includes(query) ||
        topic.formula?.toLowerCase().includes(query) ||
        topic.summary_es?.toLowerCase().includes(query) ||
        topic.signals?.some((sig) => sig.toLowerCase().includes(query)) ||
        topic.search_terms?.some((st) => st.toLowerCase().includes(query)) ||
        topic.examples?.some(
          (ex) =>
            ex.en?.toLowerCase().includes(query) ||
            ex.es?.toLowerCase().includes(query)
        )
      )
    })
  }, [
    allTopics,
    activeTrack,
    selectedLevel,
    selectedGroup,
    selectedCategory,
    activeGroupObj,
    statusFilter,
    searchQuery,
    isTopicCompleted,
  ])

  // Progreso y siguiente paso sugerido de la ruta guiada activa
  const activeTrackStats = useMemo(() => {
    if (!activeTrack) return null
    const topics = activeTrack.topicIds
      .map((id) => allTopics.find((t) => t.id === id))
      .filter(Boolean)
    const done = topics.filter((t) => isTopicCompleted(t.id)).length
    const total = topics.length
    const nextPending = topics.find((t) => !isTopicCompleted(t.id)) || topics[0] || null
    const pct = total > 0 ? Math.round((done / total) * 100) : 0
    return { done, total, pct, nextPending }
  }, [activeTrack, allTopics, isTopicCompleted])

  // Progreso del nivel actual o global
  const progressStats = useMemo(() => {
    const pool =
      selectedLevel === 'all'
        ? allTopics
        : allTopics.filter((t) => t.level === selectedLevel)
    const done = pool.filter((t) => isTopicCompleted(t.id)).length
    const total = pool.length
    const pct = total > 0 ? Math.round((done / total) * 100) : 0
    return { done, total, pct }
  }, [allTopics, selectedLevel, isTopicCompleted])

  const hasActiveFilters =
    Boolean(activeTrack) ||
    selectedLevel !== 'all' ||
    selectedGroup !== 'all' ||
    selectedCategory !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    if (activeTrack) setSearchParams({}, { replace: true })
    setSelectedLevel('all')
    setSelectedGroup('all')
    setSelectedCategory('all')
    setStatusFilter('all')
    setSearchQuery('')
  }

  const openTopic = (topicId) => {
    navigate(
      activeTrack
        ? `/quick-learn/${topicId}?track=${encodeURIComponent(activeTrack.id)}`
        : `/quick-learn/${topicId}`
    )
  }

  return (
    <div className="flex-1 w-full max-w-5xl px-4 sm:px-6 pt-2 pb-16 text-left">
      {/* ================= ENCABEZADO COMPACTO Y PROGRESO ================= */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 mb-6 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Guía Curricular A1–C2</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
            Quick <span className="text-amber-500">Learn</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl text-pretty">
            {selectedLevel !== 'all' && LEVEL_METADATA[selectedLevel]?.desc
              ? `${LEVEL_METADATA[selectedLevel].label}: ${LEVEL_METADATA[selectedLevel].desc}.`
              : 'Estudia reglas, contrastes y ejemplos con roles cromáticos y audio neuronal Piper TTS.'}
          </p>
        </div>

        {/* Indicador de avance discreto */}
        {!loading && (
          <div className="md:w-56 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-500 dark:text-slate-400">
                {selectedLevel === 'all' ? 'Avance total' : `Avance ${selectedLevel}`}
              </span>
              <span className="text-slate-800 dark:text-slate-200 font-mono">
                {progressStats.done}/{progressStats.total} ({progressStats.pct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressStats.pct}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {/* ================= FRANJA DE ACCESO AL CENTRO DE REFERENCIA ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200/70 dark:border-slate-800/70 text-xs">
        <button
          type="button"
          onClick={() => navigate('/quick-learn/reference')}
          className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
        >
          <BookMarked size={14} className="text-amber-500" />
          <span>Centro de Referencia</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { tab: 'tenses', label: 'Mapa de 12 Tiempos' },
            { tab: 'irregulars', label: '94 Irregulares' },
            { tab: 'phrasals', label: 'Phrasal Verbs' },
            { tab: 'vocabulary', label: '180 Palabras' },
            { tab: 'glossary', label: 'Glosario' },
          ].map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => navigate(`/quick-learn/reference?tab=${item.tab}`)}
              className="px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300 font-medium transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= FRANJA DE RUTAS GUIADAS (MINI-TRACKS) ================= */}
      <div className="space-y-3 pb-5 mb-5 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
            <Compass size={14} className="text-emerald-500" />
            <span>Rutas guiadas</span>
            <span className="font-normal text-slate-400 dark:text-slate-500">
              · recorridos cortos por objetivo
            </span>
          </div>
          {activeTrack && (
            <button
              type="button"
              onClick={() => handleSelectTrack(null)}
              className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
            >
              Ver catálogo completo ({allTopics.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STUDY_TRACKS.map((track) => {
            const isActive = activeTrack?.id === track.id
            const doneCount = track.topicIds.filter((id) => isTopicCompleted(id)).length
            const totalCount = track.topicIds.length
            const allDone = doneCount === totalCount

            return (
              <button
                key={track.id}
                type="button"
                onClick={() => handleSelectTrack(track.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400'
                }`}
              >
                <span>{track.title}</span>
                <span
                  className={`font-mono text-[0.6875rem] ${
                    isActive
                      ? 'text-slate-300 dark:text-slate-600'
                      : allDone
                        ? 'text-emerald-500 font-bold'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {doneCount}/{totalCount}
                </span>
              </button>
            )
          })}
        </div>

        {/* Banner editorial de la ruta activa */}
        {activeTrack && activeTrackStats && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pl-4 pr-4 py-3.5 rounded-r-xl bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border-l-3 border-emerald-500">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[0.6875rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  Ruta · {activeTrack.levelRange}
                </span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activeTrack.title}
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {activeTrackStats.done}/{activeTrackStats.total} ({activeTrackStats.pct}%)
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 text-pretty">
                {activeTrack.subtitle}
              </p>
            </div>

            {activeTrackStats.nextPending && (
              <button
                type="button"
                onClick={() => openTopic(activeTrackStats.nextPending.id)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <Play size={13} />
                <span>
                  {activeTrackStats.done === activeTrackStats.total
                    ? 'Repasar desde el paso 1'
                    : activeTrackStats.done === 0
                      ? 'Empezar ruta'
                      : `Continuar: ${activeTrackStats.nextPending.title_en}`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ================= BARRA DE BÚSQUEDA Y FILTROS COMPACTA ================= */}
      <section aria-label="Filtros del catálogo" className="space-y-3.5 mb-6">
        {/* Fila 1: Buscador + Estado + Modo de Vista */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar tema, fórmula (S-V-O, OSASCOMP), señal o ejemplo..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {/* Filtro por estado de estudio */}
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'pending', label: 'Pendientes' },
                { id: 'completed', label: `Estudiados (${completedCount})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    statusFilter === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Selector Vista Ruta vs Vista Tarjetas */}
            <div
              className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
              role="group"
              aria-label="Modo de visualización"
            >
              <button
                type="button"
                onClick={() => setViewMode('path')}
                title="Vista Ruta de Estudio"
                aria-label="Vista Ruta de Estudio"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'path'
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-2xs'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <List size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Vista Tarjetas"
                aria-label="Vista Tarjetas"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-2xs'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Fila 2: Niveles MCER y Macro-grupos con wrap limpio (ocultos cuando hay ruta guiada activa) */}
        {!activeTrack && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
          {/* Niveles MCER */}
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.keys(LEVEL_METADATA).map((lvlKey) => {
              const lvl = LEVEL_METADATA[lvlKey]
              const count = levelCounts[lvlKey] || 0
              const isSelected = selectedLevel === lvlKey

              return (
                <button
                  key={lvlKey}
                  type="button"
                  onClick={() => setSelectedLevel(lvlKey)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span>{lvl.badge}</span>
                  <span
                    className={`text-[0.6875rem] ${
                      isSelected ? 'text-amber-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* 5 Macro-grupos (reemplaza el muro de 22 botones) */}
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORY_GROUPS.map((group) => {
              const isSelected = selectedGroup === group.id
              const count = groupCounts[group.id] || 0
              if (group.id !== 'all' && count === 0) return null

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => handleSelectGroup(group.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span>{group.label}</span>
                  <span
                    className={`text-[0.6875rem] ${
                      isSelected
                        ? 'text-slate-300 dark:text-slate-600'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        )}

        {/* Fila 3 (solo bajo demanda): Subcategorías del macro-grupo elegido */}
        {!activeTrack && subCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Todo en {activeGroupObj.label}
            </button>
            {subCategories.map((catKey) => {
              const meta = CATEGORY_METADATA[catKey] || { label: catKey }
              const isSelected = selectedCategory === catKey
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setSelectedCategory(isSelected ? 'all' : catKey)}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span>{meta.label}</span>
                  <span className="text-[0.6875rem] opacity-70">
                    {categoryCounts[catKey]}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* ================= BARRA DE RESULTADOS ================= */}
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
        <span>
          Mostrando{' '}
          <strong className="text-slate-800 dark:text-slate-200">
            {filteredTopics.length}
          </strong>{' '}
          de {allTopics.length} temas
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
          >
            Restablecer filtros
          </button>
        )}
      </div>

      {/* ================= LISTADO PRINCIPAL (RUTA O TARJETAS COMPACTAS) ================= */}
      {loading ? (
        <div className="w-full text-center py-20">
          <Sparkles className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
            Cargando base curricular...
          </p>
        </div>
      ) : filteredTopics.length === 0 ? (
        <div className="w-full text-center py-16 border-t border-slate-200/80 dark:border-slate-800/80">
          <BookOpen className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300 mb-1">
            No se encontraron guías
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Prueba con otra palabra clave o cambia el nivel y la categoría.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-amber-600 cursor-pointer"
          >
            Ver todos los temas
          </button>
        </div>
      ) : viewMode === 'path' ? (
        /* ---------- VISTA RUTA DE ESTUDIO (EDITORIAL, SIN CARDS) ---------- */
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
          {filteredTopics.map((topic, idx) => {
            const catMeta = CATEGORY_METADATA[topic.category] || { label: topic.category }
            const done = isTopicCompleted(topic.id)
            const displayNumber = activeTrack ? idx + 1 : topic.sequence

            return (
              <div
                key={topic.id}
                onClick={() => openTopic(topic.id)}
                className="group flex items-start sm:items-center gap-3.5 py-3.5 px-2 -mx-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-900/70 transition-colors cursor-pointer"
              >
                {/* Check rápido de completado */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleTopicCompleted(topic.id)
                  }}
                  aria-label={done ? 'Desmarcar como estudiado' : 'Marcar como estudiado'}
                  title={done ? 'Estudiado (clic para desmarcar)' : 'Marcar como estudiado'}
                  className={`mt-0.5 sm:mt-0 shrink-0 transition-colors cursor-pointer ${
                    done
                      ? 'text-emerald-500 hover:text-emerald-600'
                      : 'text-slate-300 dark:text-slate-700 hover:text-amber-500'
                  }`}
                >
                  {done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                </button>

                {/* Número de secuencia o paso dentro de la ruta */}
                <span className="hidden sm:inline-block w-7 shrink-0 font-mono text-xs text-slate-400 dark:text-slate-500 text-right">
                  {String(displayNumber || '').padStart(2, '0')}
                </span>

                {/* Nivel */}
                <span
                  className={`shrink-0 text-[0.6875rem] font-bold uppercase px-2 py-0.5 rounded-md border ${
                    LEVEL_BADGE_STYLES[topic.level] || LEVEL_BADGE_STYLES.A1
                  }`}
                >
                  {topic.level}
                </span>

                {/* Título, subtítulo y fórmula */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2
                      className={`text-sm sm:text-[0.95rem] font-bold transition-colors group-hover:text-amber-600 dark:group-hover:text-amber-400 ${
                        done
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {topic.title_en}
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {topic.title_es}
                    </span>
                  </div>
                  {topic.formula && (
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {topic.formula}
                    </p>
                  )}
                </div>

                {/* Metadatos derecha */}
                <div className="hidden md:flex items-center gap-3 shrink-0 text-xs text-slate-400 dark:text-slate-500">
                  <span className="max-w-[9rem] truncate">{catMeta.label}</span>
                  {topic.estimated_reading_minutes && (
                    <span className="inline-flex items-center gap-1 w-12 justify-end">
                      <Clock size={12} />
                      <span>{topic.estimated_reading_minutes}m</span>
                    </span>
                  )}
                </div>

                <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-700 group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all shrink-0 mt-1 sm:mt-0" />
              </div>
            )
          })}
        </div>
      ) : (
        /* ---------- VISTA TARJETAS COMPACTAS (OPCIONAL) ---------- */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTopics.map((topic) => {
            const catMeta = CATEGORY_METADATA[topic.category] || { label: topic.category }
            const done = isTopicCompleted(topic.id)

            return (
              <div
                key={topic.id}
                onClick={() => openTopic(topic.id)}
                className="flex flex-col p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 hover:border-amber-500/70 transition-colors cursor-pointer group text-left"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[0.6875rem] font-bold uppercase px-2 py-0.5 rounded-md border shrink-0 ${
                        LEVEL_BADGE_STYLES[topic.level] || LEVEL_BADGE_STYLES.A1
                      }`}
                    >
                      {topic.level}
                    </span>
                    <span className="text-[0.6875rem] font-medium text-slate-400 truncate">
                      {catMeta.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleTopicCompleted(topic.id)
                    }}
                    aria-label={done ? 'Desmarcar como estudiado' : 'Marcar como estudiado'}
                    className={`shrink-0 transition-colors cursor-pointer ${
                      done
                        ? 'text-emerald-500'
                        : 'text-slate-300 dark:text-slate-700 hover:text-amber-500'
                    }`}
                  >
                    {done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                  </button>
                </div>

                <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors leading-snug">
                  {topic.title_en}
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 mb-2.5">
                  {topic.title_es}
                </p>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2 mb-3">
                  {topic.summary_es}
                </p>

                {topic.formula && (
                  <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-slate-800/80 font-mono text-xs text-amber-700 dark:text-amber-400 truncate">
                    {topic.formula}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
