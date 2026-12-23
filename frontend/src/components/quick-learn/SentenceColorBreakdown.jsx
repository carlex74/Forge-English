import { useState } from 'react'
import { Volume2, Pause, Eye, EyeOff } from 'lucide-react'
import {
  ROLE_COLOR_STYLES,
  ROLE_LABELS,
  ROLE_DEFAULT_COLORS,
} from '../../core/utils/grammarRoles'

export const SentenceColorBreakdown = ({
  sentence,
  onPlayAudio,
  isPlaying = false,
  showLabel = true,
  hideTranslation = false,
  activeRole = null,
  onRoleSelect,
  variant = 'editorial',
}) => {
  const [peekKey, setPeekKey] = useState(null)

  if (!sentence) return null

  const currentKey = `${hideTranslation}:${sentence.en || ''}`
  const peekTranslation = peekKey === currentKey
  const tokens = sentence.tokens || []
  const isCompact = variant === 'compact'
  const showEs = !hideTranslation || peekTranslation

  return (
    <div
      className={`flex flex-col text-left ${
        isCompact ? 'gap-2 py-1' : 'gap-2.5 py-4 first:pt-1 last:pb-1'
      }`}
    >
      {/* Fila principal: tokens en secuencia + botón de audio discreto */}
      <div className="flex items-start justify-between gap-4">
        <div
          className={`flex flex-wrap items-end ${
            isCompact ? 'gap-x-1 gap-y-2' : 'gap-x-1.5 gap-y-3'
          }`}
        >
          {tokens.map((token, idx) => {
            // Espacios en blanco explícitos
            if (token.role === 'punctuation' && token.text.trim() === '') {
              return (
                <span key={idx} className="inline-block w-1.5 select-none" aria-hidden="true">
                  {' '}
                </span>
              )
            }

            // Signos de puntuación
            if (token.role === 'punctuation' || (!token.color && !token.role)) {
              return (
                <span
                  key={idx}
                  className={`${
                    isCompact ? 'text-base' : 'text-lg'
                  } font-semibold text-slate-400 dark:text-slate-500 self-start pt-0.5 select-text`}
                >
                  {token.text}
                </span>
              )
            }

            const styles =
              ROLE_COLOR_STYLES[token.color] ||
              ROLE_COLOR_STYLES[ROLE_DEFAULT_COLORS[token.role]] ||
              ROLE_COLOR_STYLES.slate
            const roleLabel = ROLE_LABELS[token.role] || token.role
            const isHighlighted = activeRole && activeRole === token.role
            const isDimmed = activeRole && activeRole !== token.role

            const handleTokenClick = () => {
              if (!onRoleSelect) return
              onRoleSelect(activeRole === token.role ? null : token.role)
            }

            return (
              <span
                key={idx}
                onClick={onRoleSelect ? handleTokenClick : undefined}
                title={roleLabel}
                className={`inline-flex flex-col items-center transition-opacity duration-150 ${
                  onRoleSelect ? 'cursor-pointer' : ''
                } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
              >
                <span
                  className={`px-2 py-0.5 rounded-md font-semibold tracking-normal leading-snug select-text transition-all ${
                    isCompact ? 'text-[0.95rem]' : 'text-base md:text-[1.1rem]'
                  } ${styles.token} ${isHighlighted ? styles.activeRing : ''}`}
                >
                  {token.text}
                </span>
                {showLabel && roleLabel && (
                  <span
                    className={`text-[0.6875rem] font-semibold mt-1 leading-none tracking-tight ${styles.label}`}
                  >
                    {roleLabel}
                  </span>
                )}
              </span>
            )
          })}
        </div>

        {/* Botón Piper TTS */}
        {onPlayAudio && sentence.en && (
          <button
            type="button"
            onClick={() => onPlayAudio(sentence.en)}
            className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer mt-0.5 ${
              isPlaying
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10'
            }`}
            title={isPlaying ? 'Detener audio' : 'Escuchar pronunciación (Piper TTS)'}
            aria-label={isPlaying ? 'Detener audio' : `Escuchar: ${sentence.en}`}
          >
            {isPlaying ? <Pause size={16} /> : <Volume2 size={16} />}
          </button>
        )}
      </div>

      {/* Traducción al español (con soporte Active Recall) */}
      {sentence.es && (
        <div className="flex items-center gap-2 min-h-[1.35rem]">
          {showEs ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed text-pretty">
              {sentence.es}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setPeekKey(currentKey)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              <Eye size={13} />
              <span>Revelar traducción</span>
            </button>
          )}
          {hideTranslation && peekTranslation && (
            <button
              type="button"
              onClick={() => setPeekKey(null)}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer ml-1"
              title="Volver a ocultar traducción"
            >
              <EyeOff size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
