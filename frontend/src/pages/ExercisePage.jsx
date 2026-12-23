import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Brain, Sparkles, BarChart3 } from 'lucide-react'
import { fetchExercise, evaluateExercise, explainSentence } from '../core/services/exerciseService'
import { ExerciseSentence } from '../components/exercise/ExerciseSentence'

export const ExercisePage = () => {
  const { difficulty, mode } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const inputRef = useRef(null)

  const [userAnswer, setUserAnswer] = useState('')
  const [evaluationStatus, setEvaluationStatus] = useState(null)
  const [exerciseCount, setExerciseCount] = useState(0)
  const [explanation, setExplanation] = useState(null)
  const [srsFeedback, setSrsFeedback] = useState(null)

  const prefetchedCountRef = useRef(-1)
  const isTransitioningRef = useRef(false)
  const exerciseStartTimeRef = useRef(null)
  const hintsUsedRef = useRef(0)

  const isSrsMode = difficulty === 'srs'

  // Fetching de la oración actual con staleTime: Infinity para evitar refetch automático
  const { data: exerciseData, isLoading, isError } = useQuery({
    queryKey: ['exercise', difficulty, mode, exerciseCount],
    queryFn: fetchExercise,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  // Prefetch de la SIGUIENTE oración solo en modos no-SRS (en SRS la cola cambia tras evaluar)
  useEffect(() => {
    if (!isSrsMode && exerciseData && prefetchedCountRef.current !== exerciseCount) {
      prefetchedCountRef.current = exerciseCount
      queryClient.prefetchQuery({
        queryKey: ['exercise', difficulty, mode, exerciseCount + 1],
        queryFn: fetchExercise,
        staleTime: Infinity,
      })
    }
  }, [exerciseData, difficulty, mode, exerciseCount, isSrsMode, queryClient])

  // Reset del cronómetro y pistas al cargar una nueva oración
  useEffect(() => {
    if (exerciseData) {
      exerciseStartTimeRef.current = Date.now()
      hintsUsedRef.current = 0
    }
  }, [exerciseData, exerciseCount])

  // Reset del contador si cambia la dificultad o modo
  useEffect(() => {
    prefetchedCountRef.current = -1
    hintsUsedRef.current = 0
    setExerciseCount(0)
    setEvaluationStatus(null)
    setUserAnswer('')
    setExplanation(null)
    setSrsFeedback(null)
  }, [difficulty, mode])

  const getTargetWord = () => {
    if (!exerciseData?.exercise) return ''
    return exerciseData.exercise.targets ? exerciseData.exercise.targets[0] : exerciseData.exercise.target_word
  }

  const getTargetLemma = () => {
    return exerciseData?.exercise?.lemma || exerciseData?.srs_meta?.word || ''
  }

  // React Query: Mutación para evaluar la respuesta y registrar SRS automáticamente
  const evaluateMutation = useMutation({
    mutationFn: (payload) => {
      const startedAt = exerciseStartTimeRef.current
      const elapsedMs = startedAt ? Math.max(0, Date.now() - startedAt) : undefined
      return evaluateExercise({
        ...payload,
        lemma: getTargetLemma() || undefined,
        sentence_id: exerciseData?.id_sentence,
        exercise_mode: mode || 'fill',
        difficulty: difficulty || 'sencilla',
        hints_used: hintsUsedRef.current,
        response_time_ms: elapsedMs,
      })
    },
    onSuccess: (data) => {
      if (data.is_correct) {
        setEvaluationStatus('correct')
      } else {
        setEvaluationStatus('incorrect')
      }
      if (data.srs) {
        setSrsFeedback(data.srs)
      }
      setUserAnswer(getTargetWord())
      // Refrescar métricas del dashboard y contadores del menú
      queryClient.invalidateQueries({ queryKey: ['srs-stats'] })
      queryClient.invalidateQueries({ queryKey: ['srs-due'] })
    }
  })

  const isInputWrong = () => {
    const target = getTargetWord().toLowerCase()
    const input = userAnswer.toLowerCase()
    if (!input) return false
    return !target.startsWith(input)
  }

  const explainMutation = useMutation({
    mutationFn: explainSentence,
    onSuccess: (data) => {
      setExplanation(data.breakdown)
    }
  })

  const handleExplain = () => {
    if (!exerciseData?.exercise) return
    const originalText = exerciseData.exercise.original_sentence || exerciseData.original_sentence
    explainMutation.mutate(originalText || exerciseData.exercise.original_sentence)
  }

  const handleHintUsed = () => {
    hintsUsedRef.current += 1
  }

  const handleNext = () => {
    if (isTransitioningRef.current) return
    isTransitioningRef.current = true
    setEvaluationStatus(null)
    setUserAnswer('')
    setExplanation(null)
    setSrsFeedback(null)
    hintsUsedRef.current = 0
    setExerciseCount((c) => c + 1)
    setTimeout(() => {
      isTransitioningRef.current = false
    }, 300)
  }

  // Permite avanzar con Enter cuando ya está evaluado
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && evaluationStatus !== null) {
        e.preventDefault()
        e.stopPropagation()
        handleNext()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [evaluationStatus])

  // Forzar foco en el input al cargar una nueva oración o al continuar
  useEffect(() => {
    if (evaluationStatus === null && inputRef.current) {
      inputRef.current.focus()
    }
  }, [exerciseData, evaluationStatus])

  const srsMeta = exerciseData?.srs_meta

  return (
    <motion.div
      key="exercise"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      className="flex flex-col items-center max-w-3xl w-full gap-6"
    >
      {/* Indicador de sesión SRS cuando se practica en modo Repaso Inteligente */}
      {isSrsMode && srsMeta && !isLoading && !isError && (
        <div className="w-full flex flex-wrap items-center justify-between gap-3 px-5 py-3 rounded-2xl bg-violet-500/10 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-800/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-600 text-white">
              {srsMeta.is_review ? <Brain size={16} /> : <Sparkles size={16} />}
            </div>
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                {srsMeta.is_review ? 'Repaso Espaciado (SM-2)' : 'Al día · Nueva palabra'}
                {srsMeta.is_review && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-600 text-white">
                    {srsMeta.due_count} {srsMeta.due_count === 1 ? 'pendiente' : 'pendientes'}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {srsMeta.is_review
                  ? `Repeticiones: ${srsMeta.repetitions} · Facilidad: ${srsMeta.ease_factor} · Fallos previos: ${srsMeta.lapses}`
                  : 'No tenés palabras vencidas ahora; practicando vocabulario nuevo para tu cola SRS.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/stats')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white/80 dark:bg-slate-900/80 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-950/60 transition-colors"
          >
            <BarChart3 size={14} />
            <span>Ver estadísticas</span>
          </button>
        </div>
      )}

      <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 md:p-12 rounded-3xl shadow-sm min-h-[200px] flex items-center justify-center">
        <ExerciseSentence
          exerciseData={exerciseData}
          isLoading={isLoading}
          isError={isError}
          userAnswer={userAnswer}
          setUserAnswer={setUserAnswer}
          evaluationStatus={evaluationStatus}
          evaluateMutation={evaluateMutation}
          handleNext={handleNext}
          getTargetWord={getTargetWord}
          isInputWrong={isInputWrong}
          inputRef={inputRef}
          handleExplain={handleExplain}
          explanation={explanation}
          isExplaining={explainMutation.isPending}
          onHintUsed={handleHintUsed}
          srsFeedback={srsFeedback}
        />
      </div>

      {exerciseData?.exercise && !isLoading && !isError && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="text-center bg-white dark:bg-slate-900 px-6 py-4 rounded-2xl border border-slate-200 dark:border-slate-800"
        >
          <p className="text-slate-400 dark:text-slate-500 font-bold tracking-widest text-xs uppercase mb-2">Traducción</p>
          <p className="text-lg md:text-xl text-slate-700 dark:text-slate-200 font-medium">
            {exerciseData.exercise.traduced_sentence || exerciseData.traduced_sentence}
          </p>
        </motion.div>
      )}
    </motion.div>
  )
}
