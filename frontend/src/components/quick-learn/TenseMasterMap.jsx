import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Volume2, Pause, ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import {
  ANCHOR_VERBS,
  SENTENCE_FORMS,
  ASPECT_ROWS,
  TIME_COLUMNS,
  TENSE_MATRIX,
} from '../../core/utils/tenseMatrixData'

const LEVEL_PILL = {
  A1: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/12',
  A2: 'text-teal-700 dark:text-teal-400 bg-teal-500/12',
  B1: 'text-blue-700 dark:text-blue-400 bg-blue-500/12',
  B2: 'text-indigo-700 dark:text-indigo-400 bg-indigo-500/12',
}

// Mini línea de tiempo vectorial (Pasado | Ahora | Futuro) para comprensión visual inmediata
const MiniTimeline = ({ type }) => {
  return (
    <svg
      viewBox="0 0 120 20"
      className="w-24 h-4 shrink-0 text-slate-400 dark:text-slate-600"
      aria-hidden="true"
    >
      {/* Eje temporal base */}
      <line x1="6" y1="10" x2="114" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {/* Marca "Ahora" en el centro (x=60) */}
      <line x1="60" y1="4" x2="60" y2="16" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />

      {type === 'past-point' && <circle cx="30" cy="10" r="3.5" className="fill-blue-500" />}
      {type === 'present-habit' && (
        <>
          <circle cx="34" cy="10" r="2.2" className="fill-emerald-500/70" />
          <circle cx="60" cy="10" r="3" className="fill-emerald-500" />
          <circle cx="86" cy="10" r="2.2" className="fill-emerald-500/70" />
        </>
      )}
      {type === 'future-point' && <circle cx="92" cy="10" r="3.5" className="fill-purple-500" />}

      {type === 'past-span' && (
        <line x1="20" y1="10" x2="46" y2="10" className="stroke-blue-500" strokeWidth="4" strokeLinecap="round" />
      )}
      {type === 'present-span' && (
        <line x1="48" y1="10" x2="72" y2="10" className="stroke-emerald-500" strokeWidth="4" strokeLinecap="round" />
      )}
      {type === 'future-span' && (
        <line x1="78" y1="10" x2="104" y2="10" className="stroke-purple-500" strokeWidth="4" strokeLinecap="round" />
      )}

      {type === 'past-before-past' && (
        <>
          <circle cx="22" cy="10" r="3.2" className="fill-blue-500" />
          <line x1="25" y1="10" x2="42" y2="10" className="stroke-blue-400" strokeWidth="2" />
          <circle cx="44" cy="10" r="2.2" className="fill-slate-400" />
        </>
      )}
      {type === 'past-to-now' && (
        <>
          <circle cx="30" cy="10" r="3" className="fill-emerald-500/80" />
          <line x1="32" y1="10" x2="58" y2="10" className="stroke-emerald-500" strokeWidth="2.5" />
          <circle cx="60" cy="10" r="3" className="fill-emerald-500" />
        </>
      )}
      {type === 'before-future' && (
        <>
          <line x1="62" y1="10" x2="90" y2="10" className="stroke-purple-500" strokeWidth="2.5" />
          <circle cx="92" cy="10" r="3" className="fill-purple-500" />
        </>
      )}

      {type === 'past-duration' && (
        <>
          <line x1="16" y1="10" x2="43" y2="10" className="stroke-blue-500" strokeWidth="4" strokeLinecap="round" />
          <circle cx="45" cy="10" r="2.4" className="fill-slate-300 dark:fill-slate-400" />
        </>
      )}
      {type === 'duration-to-now' && (
        <>
          <line x1="24" y1="10" x2="59" y2="10" className="stroke-emerald-500" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="10" r="3" className="fill-emerald-400" />
        </>
      )}
      {type === 'duration-to-future' && (
        <>
          <line x1="56" y1="10" x2="92" y2="10" className="stroke-purple-500" strokeWidth="4" strokeLinecap="round" />
          <circle cx="94" cy="10" r="2.6" className="fill-purple-300" />
        </>
      )}
    </svg>
  )
}

export const TenseMasterMap = ({ onPlayAudio, playingAudioText }) => {
  const navigate = useNavigate()
  const [selectedVerb, setSelectedVerb] = useState('write')
  const [selectedForm, setSelectedForm] = useState('affirmative')
  const [hideTranslations, setHideTranslations] = useState(false)

  const activeVerbMeta = ANCHOR_VERBS.find((v) => v.id === selectedVerb) || ANCHOR_VERBS[0]

  return (
    <div className="space-y-6">
      {/* Controles interactivos: Verbo ancla + Forma (+ / - / ?) + Active Recall */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Verbo modelo:
          </span>
          <div className="inline-flex flex-wrap gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            {ANCHOR_VERBS.map((verb) => (
              <button
                key={verb.id}
                type="button"
                onClick={() => setSelectedVerb(verb.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedVerb === verb.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {verb.label}
              </button>
            ))}
          </div>
          <span className="hidden md:inline font-mono text-xs text-slate-400 dark:text-slate-500">
            {activeVerbMeta.detail}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector Afirmativa / Negativa / Pregunta */}
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            {SENTENCE_FORMS.map((form) => (
              <button
                key={form.id}
                type="button"
                onClick={() => setSelectedForm(form.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedForm === form.id
                    ? 'bg-amber-500 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="font-mono font-bold">{form.symbol}</span>
                <span>{form.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHideTranslations((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              hideTranslations
                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {hideTranslations ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{hideTranslations ? 'Español oculto' : 'Ocultar español'}</span>
          </button>
        </div>
      </div>

      {/* Cabecera de columnas en escritorio */}
      <div className="hidden lg:grid lg:grid-cols-3 gap-x-6 px-1 text-xs font-bold uppercase tracking-wider">
        {TIME_COLUMNS.map((col) => (
          <div key={col.id} className={`flex items-center justify-between ${col.accent}`}>
            <span>{col.label}</span>
            <span className="text-[0.6875rem] font-normal text-slate-400 dark:text-slate-500 normal-case">
              {col.id === 'past' ? 'Antes de ahora' : col.id === 'present' ? 'Ahora / habitual' : 'Después de ahora'}
            </span>
          </div>
        ))}
      </div>

      {/* 4 Filas por Aspecto (Simple, Continuo, Perfecto, Perfecto Continuo) */}
      <div className="space-y-8">
        {ASPECT_ROWS.map((aspect) => (
          <section key={aspect.id} className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pb-1.5 border-b border-slate-200/80 dark:border-slate-800/80">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {aspect.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{aspect.summary_es}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-800/80">
              {TIME_COLUMNS.map((timeCol, colIdx) => {
                const cell = TENSE_MATRIX[aspect.id][timeCol.id]
                const example = cell.examples[selectedVerb][selectedForm]
                const formula = cell.formula[selectedForm]
                const isPlaying = playingAudioText === example.en

                return (
                  <div
                    key={timeCol.id}
                    className={`flex flex-col justify-between gap-3 py-4 lg:py-2 ${
                      colIdx === 0
                        ? 'lg:pr-5'
                        : colIdx === 1
                          ? 'lg:px-5'
                          : 'lg:pl-5'
                    }`}
                  >
                    <div className="space-y-2">
                      {/* Encabezado de celda: nombre + nivel + mini timeline */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {cell.name}
                          </span>
                          <span
                            className={`text-[0.6875rem] font-bold px-1.5 py-0.5 rounded ${
                              LEVEL_PILL[cell.level] || LEVEL_PILL.A1
                            }`}
                          >
                            {cell.level}
                          </span>
                        </div>
                        <MiniTimeline type={cell.timeline} />
                      </div>

                      {/* Fórmula */}
                      <p className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                        {formula}
                      </p>

                      {/* Oración viva + botón de audio */}
                      <div className="flex items-start justify-between gap-2 pt-0.5">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-[0.9375rem] font-semibold text-slate-800 dark:text-slate-100 leading-snug text-pretty">
                            {example.en}
                          </p>
                          {!hideTranslations && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              {example.es}
                            </p>
                          )}
                        </div>
                        {onPlayAudio && (
                          <button
                            type="button"
                            onClick={() => onPlayAudio(example.en)}
                            className={`p-1.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
                              isPlaying
                                ? 'bg-amber-500 text-white'
                                : 'text-slate-400 hover:text-amber-500 hover:bg-amber-500/10'
                            }`}
                            title="Escuchar con Piper TTS"
                            aria-label={`Escuchar: ${example.en}`}
                          >
                            {isPlaying ? <Pause size={14} /> : <Volume2 size={14} />}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Pie: pista de uso + acceso a la ficha completa */}
                    <div className="flex items-end justify-between gap-2 pt-1 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 leading-snug">
                        {cell.cue_es}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/quick-learn/${cell.topicId}`)}
                        className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                      >
                        <span>Ficha</span>
                        <ArrowUpRight size={13} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
