import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Sparkles,
  Search,
  X,
  Volume2,
  Pause,
  Gauge,
  Eye,
  EyeOff,
  Grid3X3,
  ListOrdered,
  Shuffle,
  BookA,
  BookMarked,
  ArrowUpRight,
} from 'lucide-react'
import {
  getReferenceData,
  getCurriculumLevels,
  classifyIrregularPattern,
} from '../core/services/curriculumService'
import { getAudioTtsUrl } from '../core/services/exerciseService'
import { TenseMasterMap } from '../components/quick-learn/TenseMasterMap'
import { SentenceColorBreakdown } from '../components/quick-learn/SentenceColorBreakdown'

const VALID_TABS = ['tenses', 'irregulars', 'phrasals', 'vocabulary', 'glossary']

const PATTERN_DESCRIPTIONS = {
  all: 'Todos los verbos irregulares ordenados alfabéticamente.',
  'A-A-A': 'Las tres formas son idénticas (ej. cut · cut · cut).',
  'A-B-B': 'Pasado y participio coinciden — el grupo más fácil de memorizar (ej. buy · bought · bought).',
  'A-B-A': 'Base y participio coinciden; solo cambia el pasado (ej. become · became · become).',
  'A-B-C': 'Las tres formas cambian (ej. begin · began · begun).',
}

const PATTERN_BADGE = {
  'A-A-A': 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  'A-B-B': 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
  'A-B-A': 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  'A-B-C': 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
}

export const QuickLearnReferencePage = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : 'tenses'

  const [reference, setReference] = useState(null)
  const [levels, setLevels] = useState([])
  const [loading, setLoading] = useState(true)

  // Audio TTS compartido entre todas las pestañas
  const [playbackRate, setPlaybackRate] = useState(1)
  const [playingAudioText, setPlayingAudioText] = useState(null)
  const audioRef = useRef(null)

  // Estado Pestaña: Verbos Irregulares
  const [verbQuery, setVerbQuery] = useState('')
  const [verbPattern, setVerbPattern] = useState('all')
  const [drillVerbs, setDrillVerbs] = useState(false)
  const [revealedVerbs, setRevealedVerbs] = useState({})

  // Estado Pestaña: Phrasal Verbs
  const [phrasalQuery, setPhrasalQuery] = useState('')
  const [phrasalPattern, setPhrasalPattern] = useState('all')
  const [hidePhrasalEs, setHidePhrasalEs] = useState(false)

  // Estado Pestaña: Vocabulario
  const [vocabQuery, setVocabQuery] = useState('')
  const [selectedDomain, setSelectedDomain] = useState('all')
  const [hideVocabEs, setHideVocabEs] = useState(false)
  const [revealedVocab, setRevealedVocab] = useState({})

  // Estado Pestaña: Glosario
  const [glossaryQuery, setGlossaryQuery] = useState('')

  useEffect(() => {
    let isMounted = true
    Promise.all([getReferenceData(), getCurriculumLevels()]).then(([refData, levelsData]) => {
      if (isMounted) {
        setReference(refData)
        setLevels(levelsData)
        setLoading(false)
      }
    })

    return () => {
      isMounted = false
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate
    }
  }, [playbackRate])

  const handleSelectTab = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true })
  }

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

  // Datos enriquecidos de verbos irregulares
  const irregularVerbs = useMemo(() => {
    const raw = reference?.irregular_verbs || []
    return raw.map((v) => ({ ...v, pattern: classifyIrregularPattern(v) }))
  }, [reference])

  const verbPatternCounts = useMemo(() => {
    const counts = { all: irregularVerbs.length, 'A-A-A': 0, 'A-B-B': 0, 'A-B-A': 0, 'A-B-C': 0 }
    irregularVerbs.forEach((v) => {
      counts[v.pattern] = (counts[v.pattern] || 0) + 1
    })
    return counts
  }, [irregularVerbs])

  const filteredIrregulars = useMemo(() => {
    const q = verbQuery.trim().toLowerCase()
    return irregularVerbs.filter((v) => {
      if (verbPattern !== 'all' && v.pattern !== verbPattern) return false
      if (!q) return true
      return (
        v.base.toLowerCase().includes(q) ||
        v.past.toLowerCase().includes(q) ||
        v.participle.toLowerCase().includes(q) ||
        v.meaning_es.toLowerCase().includes(q)
      )
    })
  }, [irregularVerbs, verbPattern, verbQuery])

  // Datos de Phrasal Verbs
  const phrasalVerbs = useMemo(() => reference?.multiword_verbs || [], [reference])

  const phrasalPatterns = useMemo(() => {
    const set = new Set()
    phrasalVerbs.forEach((p) => {
      if (p.pattern_es) set.add(p.pattern_es)
    })
    return ['all', ...Array.from(set)]
  }, [phrasalVerbs])

  const filteredPhrasals = useMemo(() => {
    const q = phrasalQuery.trim().toLowerCase()
    return phrasalVerbs.filter((p) => {
      if (phrasalPattern !== 'all' && p.pattern_es !== phrasalPattern) return false
      if (!q) return true
      return (
        p.expression.toLowerCase().includes(q) ||
        p.meaning_es.toLowerCase().includes(q) ||
        p.example?.en?.toLowerCase().includes(q) ||
        p.example?.es?.toLowerCase().includes(q)
      )
    })
  }, [phrasalVerbs, phrasalPattern, phrasalQuery])

  // Datos de Vocabulario por dominios
  const vocabularyDomains = useMemo(() => reference?.vocabulary_domains || [], [reference])

  const totalVocabCount = useMemo(
    () => vocabularyDomains.reduce((sum, dom) => sum + (dom.items?.length || 0), 0),
    [vocabularyDomains]
  )

  const filteredDomains = useMemo(() => {
    const q = vocabQuery.trim().toLowerCase()
    return vocabularyDomains
      .filter((dom) => selectedDomain === 'all' || dom.domain_es === selectedDomain)
      .map((dom) => ({
        ...dom,
        items: q
          ? (dom.items || []).filter(
              (item) =>
                item.en.toLowerCase().includes(q) ||
                item.es.toLowerCase().includes(q) ||
                dom.domain_es.toLowerCase().includes(q)
            )
          : dom.items || [],
      }))
      .filter((dom) => dom.items.length > 0)
  }, [vocabularyDomains, selectedDomain, vocabQuery])

  // Datos de Glosario
  const glossaryEntries = useMemo(() => {
    const entries = Object.entries(reference?.glossary || {})
    const q = glossaryQuery.trim().toLowerCase()
    if (!q) return entries
    return entries.filter(
      ([term, desc]) => term.toLowerCase().includes(q) || desc.toLowerCase().includes(q)
    )
  }, [reference, glossaryQuery])

  const tabs = [
    { id: 'tenses', label: '12 Tiempos', icon: Grid3X3 },
    { id: 'irregulars', label: `Irregulares (${irregularVerbs.length})`, icon: ListOrdered },
    { id: 'phrasals', label: `Phrasal Verbs (${phrasalVerbs.length})`, icon: Shuffle },
    { id: 'vocabulary', label: `Vocabulario (${totalVocabCount})`, icon: BookA },
    { id: 'glossary', label: 'Glosario y MCER', icon: BookMarked },
  ]

  return (
    <div className="flex-1 w-full max-w-5xl px-4 sm:px-6 pt-2 pb-16 text-left">
      {/* ================= BARRA SUPERIOR ================= */}
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-200/80 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/quick-learn')}
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Quick Learn</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            Centro de Referencia
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPlaybackRate((r) => (r === 1 ? 0.75 : 1))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            playbackRate === 0.75
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
          title="Velocidad de audio Piper TTS"
        >
          <Gauge size={13} />
          <span>Audio {playbackRate === 1 ? '1.0x' : '0.75x'}</span>
        </button>
      </nav>

      {/* ================= ENCABEZADO ================= */}
      <header className="space-y-2 mb-6">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
          Centro de <span className="text-amber-500">Referencia</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl text-pretty">
          Consulta rápida de los 12 tiempos verbales, verbos irregulares por patrón, phrasal verbs, vocabulario esencial y glosario gramatical con audio neuronal.
        </p>
      </header>

      {/* ================= PESTAÑAS PRINCIPALES (SIN OVERFLOW) ================= */}
      <div
        role="tablist"
        aria-label="Secciones del Centro de Referencia"
        className="flex flex-wrap items-center gap-1.5 pb-4 mb-6 border-b border-slate-200/80 dark:border-slate-800/80"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* ================= CONTENIDO DE LA PESTAÑA ACTIVA ================= */}
      {loading ? (
        <div className="w-full text-center py-20">
          <Sparkles className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
            Cargando tablas de referencia...
          </p>
        </div>
      ) : (
        <>
          {/* ---------- TAB 1: MAPA MAESTRO DE LOS 12 TIEMPOS ---------- */}
          {activeTab === 'tenses' && (
            <TenseMasterMap
              onPlayAudio={handlePlayAudio}
              playingAudioText={playingAudioText}
            />
          )}

          {/* ---------- TAB 2: 94 VERBOS IRREGULARES ---------- */}
          {activeTab === 'irregulars' && (
            <section className="space-y-5">
              {/* Filtros y modo práctica */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <input
                    type="text"
                    value={verbQuery}
                    onChange={(e) => setVerbQuery(e.target.value)}
                    placeholder="Buscar verbo en inglés o español (ej. write, went, comprar)..."
                    className="w-full pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  {verbQuery && (
                    <button
                      type="button"
                      onClick={() => setVerbQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDrillVerbs((v) => !v)
                    setRevealedVerbs({})
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    drillVerbs
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:text-amber-500'
                  }`}
                >
                  {drillVerbs ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>
                    {drillVerbs ? 'Modo práctica activo (clic para revelar)' : 'Ocultar pasado y participio'}
                  </span>
                </button>
              </div>

              {/* Chips de patrón mnemotécnico */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {['all', 'A-A-A', 'A-B-B', 'A-B-A', 'A-B-C'].map((pat) => (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => setVerbPattern(pat)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        verbPattern === pat
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <span className="font-mono">{pat === 'all' ? 'Todos' : pat}</span>
                      <span
                        className={`text-[0.6875rem] ${
                          verbPattern === pat ? 'text-amber-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {verbPatternCounts[pat]}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {PATTERN_DESCRIPTIONS[verbPattern]}
                </p>
              </div>

              {/* Tabla editorial limpia */}
              <div className="overflow-x-auto border-t border-slate-200/80 dark:border-slate-800/80">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800/80 text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      <th className="py-2.5 pr-4">Base</th>
                      <th className="py-2.5 px-3">Pasado (V2)</th>
                      <th className="py-2.5 px-3">Participio (V3)</th>
                      <th className="py-2.5 px-3">Significado</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">Patrón</th>
                      <th className="py-2.5 pl-2 text-right">Audio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-sm">
                    {filteredIrregulars.map((verb) => {
                      const audioPhrase = `${verb.base}, ${verb.past.replace('/', ', ')}, ${verb.participle.replace('/', ', ')}`
                      const isPlaying = playingAudioText === audioPhrase
                      const pastRevealed = !drillVerbs || revealedVerbs[`${verb.base}:past`]
                      const partRevealed = !drillVerbs || revealedVerbs[`${verb.base}:part`]

                      return (
                        <tr
                          key={verb.base}
                          className="hover:bg-slate-100/70 dark:hover:bg-slate-900/60 transition-colors"
                        >
                          <td className="py-2.5 pr-4 font-mono font-bold text-slate-900 dark:text-white">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/dictionary?search=${encodeURIComponent(verb.base)}`)
                              }
                              title={`Ver "${verb.base}" en Word Explorer`}
                              className="inline-flex items-center gap-1 hover:text-amber-500 transition-colors cursor-pointer group"
                            >
                              <span>{verb.base}</span>
                              <ArrowUpRight
                                size={12}
                                className="opacity-0 group-hover:opacity-70 transition-opacity"
                              />
                            </button>
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            {pastRevealed ? (
                              <span className="font-semibold text-blue-700 dark:text-blue-300">
                                {verb.past}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedVerbs((prev) => ({
                                    ...prev,
                                    [`${verb.base}:past`]: true,
                                  }))
                                }
                                className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-xs text-slate-500 hover:text-amber-500 cursor-pointer"
                              >
                                revelar
                              </button>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            {partRevealed ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {verb.participle}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedVerbs((prev) => ({
                                    ...prev,
                                    [`${verb.base}:part`]: true,
                                  }))
                                }
                                className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-xs text-slate-500 hover:text-amber-500 cursor-pointer"
                              >
                                revelar
                              </button>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            {verb.meaning_es}
                          </td>
                          <td className="py-2.5 px-3 hidden sm:table-cell">
                            <span
                              className={`font-mono text-[0.6875rem] font-bold px-2 py-0.5 rounded ${
                                PATTERN_BADGE[verb.pattern] || PATTERN_BADGE['A-B-C']
                              }`}
                            >
                              {verb.pattern}
                            </span>
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => handlePlayAudio(audioPhrase)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isPlaying
                                  ? 'bg-amber-500 text-white'
                                  : 'text-slate-400 hover:text-amber-500 hover:bg-amber-500/10'
                              }`}
                              title={`Escuchar: ${audioPhrase}`}
                              aria-label={`Escuchar formas de ${verb.base}`}
                            >
                              {isPlaying ? <Pause size={15} /> : <Volume2 size={15} />}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>

                {filteredIrregulars.length === 0 && (
                  <p className="text-center text-sm text-slate-500 py-12">
                    No se encontraron verbos irregulares con ese filtro.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* ---------- TAB 3: 20 PHRASAL VERBS CON DESGLOSE CROMÁTICO ---------- */}
          {activeTab === 'phrasals' && (
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <input
                    type="text"
                    value={phrasalQuery}
                    onChange={(e) => setPhrasalQuery(e.target.value)}
                    placeholder="Buscar phrasal verb, significado o ejemplo..."
                    className="w-full pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  {phrasalQuery && (
                    <button
                      type="button"
                      onClick={() => setPhrasalQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setHidePhrasalEs((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    hidePhrasalEs
                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  {hidePhrasalEs ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{hidePhrasalEs ? 'Español oculto' : 'Ocultar español'}</span>
                </button>
              </div>

              {/* Filtro por patrón gramatical (separable, intransitivo, etc.) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {phrasalPatterns.map((pat) => (
                  <button
                    key={pat}
                    type="button"
                    onClick={() => setPhrasalPattern(pat)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      phrasalPattern === pat
                        ? 'bg-amber-500 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    {pat === 'all' ? 'Todos los patrones' : pat}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                {filteredPhrasals.map((item) => (
                  <div
                    key={item.expression}
                    className="py-4 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-start"
                  >
                    <div className="md:col-span-4 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-mono text-base font-bold text-slate-900 dark:text-white">
                          {item.expression}
                        </h3>
                        {item.pattern_es && (
                          <span className="text-[0.6875rem] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.pattern_es}
                          </span>
                        )}
                      </div>
                      {!hidePhrasalEs && (
                        <p className="text-sm text-amber-700 dark:text-amber-400 font-medium">
                          {item.meaning_es}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-8">
                      {item.example && (
                        <SentenceColorBreakdown
                          sentence={item.example}
                          onPlayAudio={handlePlayAudio}
                          isPlaying={playingAudioText === item.example.en}
                          hideTranslation={hidePhrasalEs}
                          variant="compact"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ---------- TAB 4: 180 PALABRAS POR 18 DOMINIOS LÉXICOS ---------- */}
          {activeTab === 'vocabulary' && (
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <input
                    type="text"
                    value={vocabQuery}
                    onChange={(e) => setVocabQuery(e.target.value)}
                    placeholder="Buscar palabra en inglés, español o tema..."
                    className="w-full pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  {vocabQuery && (
                    <button
                      type="button"
                      onClick={() => setVocabQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setHideVocabEs((v) => !v)
                    setRevealedVocab({})
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    hideVocabEs
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  {hideVocabEs ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{hideVocabEs ? 'Significados ocultos (clic para ver)' : 'Ocultar español'}</span>
                </button>
              </div>

              {/* Chips de dominios temáticos */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDomain('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedDomain === 'all'
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  Todos ({vocabularyDomains.length})
                </button>
                {vocabularyDomains.map((dom) => (
                  <button
                    key={dom.domain_es}
                    type="button"
                    onClick={() =>
                      setSelectedDomain(selectedDomain === dom.domain_es ? 'all' : dom.domain_es)
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      selectedDomain === dom.domain_es
                        ? 'bg-amber-500 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    {dom.domain_es}
                  </button>
                ))}
              </div>

              {/* Dominios con filas editoriales limpias */}
              <div className="space-y-8 pt-2">
                {filteredDomains.map((dom) => (
                  <div key={dom.domain_es} className="space-y-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 pb-1.5 border-b border-slate-200/80 dark:border-slate-800/80">
                      {dom.domain_es}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 divide-y sm:divide-y-0 divide-slate-200/60 dark:divide-slate-800/60">
                      {dom.items.map((item) => {
                        const key = `${dom.domain_es}:${item.en}`
                        const showEs = !hideVocabEs || revealedVocab[key]
                        const isPlaying = playingAudioText === item.en

                        return (
                          <div
                            key={item.en}
                            className="flex items-center justify-between gap-2 py-2 border-b border-slate-200/60 dark:border-slate-800/60 text-sm"
                          >
                            <div className="min-w-0 flex items-baseline gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/dictionary?search=${encodeURIComponent(item.en)}`)
                                }
                                title={`Buscar "${item.en}" en Word Explorer`}
                                className="font-semibold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer text-left"
                              >
                                {item.en}
                              </button>
                              {showEs ? (
                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {item.es}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedVocab((prev) => ({ ...prev, [key]: true }))
                                  }
                                  className="text-xs text-slate-400 hover:text-amber-500 cursor-pointer"
                                >
                                  ver
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handlePlayAudio(item.en)}
                              className={`p-1 rounded-md shrink-0 transition-colors cursor-pointer ${
                                isPlaying
                                  ? 'bg-amber-500 text-white'
                                  : 'text-slate-400 hover:text-amber-500 hover:bg-amber-500/10'
                              }`}
                              title={`Escuchar "${item.en}"`}
                              aria-label={`Escuchar ${item.en}`}
                            >
                              {isPlaying ? <Pause size={13} /> : <Volume2 size={13} />}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ---------- TAB 5: GLOSARIO GRAMATICAL Y OBJETIVOS MCER ---------- */}
          {activeTab === 'glossary' && (
            <section className="space-y-10">
              <div className="space-y-5">
                <div className="relative max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <input
                    type="text"
                    value={glossaryQuery}
                    onChange={(e) => setGlossaryQuery(e.target.value)}
                    placeholder="Buscar término (ej. auxiliar, aspecto, pragmática)..."
                    className="w-full pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  {glossaryQuery && (
                    <button
                      type="button"
                      onClick={() => setGlossaryQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                  {glossaryEntries.map(([term, definition]) => (
                    <div
                      key={term}
                      className="py-4 md:border-b md:border-slate-200/70 md:dark:border-slate-800/70 space-y-1"
                    >
                      <dt className="text-sm font-bold text-slate-900 dark:text-white">{term}</dt>
                      <dd className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed text-pretty">
                        {definition}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Objetivos comunicativos MCER A1–C2 */}
              {levels.length > 0 && (
                <div className="pt-8 border-t border-slate-200/80 dark:border-slate-800/80 space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Objetivos por nivel MCER (A1–C2)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Metas orientativas de cada etapa del currículo en Quick Learn.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-y border-slate-200/80 dark:border-slate-800/80">
                    {levels.map((lvl) => (
                      <div
                        key={lvl.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6"
                      >
                        <div className="sm:w-28 shrink-0 flex items-center gap-2">
                          <span className="text-base font-extrabold text-amber-600 dark:text-amber-400">
                            {lvl.id}
                          </span>
                          <span className="text-xs text-slate-400">
                            {lvl.topic_count} temas
                          </span>
                        </div>
                        <ul className="flex-1 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                          {lvl.goals_es?.map((goal, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-600 mt-2 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-pretty">{goal}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
