import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Search, BookMarked } from 'lucide-react'
import { getReferenceData } from '../../core/services/curriculumService'

export const GlossaryDrawer = ({ isOpen, onClose }) => {
  const [glossary, setGlossary] = useState({})
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    getReferenceData().then((ref) => {
      if (isMounted && ref?.glossary) {
        setGlossary(ref.glossary)
      }
    })
    return () => {
      isMounted = false
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const filteredEntries = useMemo(() => {
    const entries = Object.entries(glossary)
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter(
      ([term, def]) => term.toLowerCase().includes(q) || def.toLowerCase().includes(q)
    )
  }, [glossary, query])

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Glosario gramatical rápido"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />

          {/* Panel lateral deslizable */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-10 w-full max-w-md h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col text-left"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <BookMarked size={16} className="text-amber-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Glosario gramatical
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar glosario"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-200/70 dark:border-slate-800/70">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar término (ej. auxiliar, aspecto, sujeto)..."
                  autoFocus
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-amber-500 outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-2">
              {filteredEntries.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-10">
                  No se encontraron términos que coincidan.
                </p>
              ) : (
                <dl className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredEntries.map(([term, def]) => (
                    <div key={term} className="py-3.5 space-y-1">
                      <dt className="text-sm font-bold text-slate-900 dark:text-white">
                        {term}
                      </dt>
                      <dd className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed text-pretty">
                        {def}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
