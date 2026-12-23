import { useState, useCallback, useEffect } from 'react'

const STORAGE_KEY = 'english_app_quick_learn_progress_v1'

const DEFAULT_STATE = {
  completedTopics: {}, // { [topicId]: isoTimestamp }
  exerciseChecks: {}, // { [exerciseId]: 'mastered' | 'review' }
  practiceDrafts: {}, // { [topicId]: string }
}

function readStoredProgress() {
  if (typeof window === 'undefined') return DEFAULT_STATE
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw)
    return {
      completedTopics: parsed?.completedTopics || {},
      exerciseChecks: parsed?.exerciseChecks || {},
      practiceDrafts: parsed?.practiceDrafts || {},
    }
  } catch {
    return DEFAULT_STATE
  }
}

function writeStoredProgress(state) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

/**
 * Hook ligero en localStorage para el progreso de estudio en Quick Learn
 * (temas marcados como estudiados, autoevaluación de ejercicios y borradores de transferencia).
 */
export function useQuickLearnProgress() {
  const [progress, setProgress] = useState(readStoredProgress)

  // Sincronización entre pestañas si el usuario abre varias fichas
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY) {
        setProgress(readStoredProgress())
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const updateProgress = useCallback((updater) => {
    setProgress((prev) => {
      const next = updater(prev)
      writeStoredProgress(next)
      return next
    })
  }, [])

  const isTopicCompleted = useCallback(
    (topicId) => Boolean(topicId && progress.completedTopics[topicId]),
    [progress.completedTopics]
  )

  const toggleTopicCompleted = useCallback(
    (topicId) => {
      if (!topicId) return false
      let nowCompleted = false
      updateProgress((prev) => {
        const nextCompleted = { ...prev.completedTopics }
        if (nextCompleted[topicId]) {
          delete nextCompleted[topicId]
          nowCompleted = false
        } else {
          nextCompleted[topicId] = new Date().toISOString()
          nowCompleted = true
        }
        return { ...prev, completedTopics: nextCompleted }
      })
      return nowCompleted
    },
    [updateProgress]
  )

  const getExerciseStatus = useCallback(
    (exerciseId) => (exerciseId ? progress.exerciseChecks[exerciseId] || null : null),
    [progress.exerciseChecks]
  )

  const setExerciseStatus = useCallback(
    (exerciseId, status) => {
      if (!exerciseId) return
      updateProgress((prev) => {
        const nextChecks = { ...prev.exerciseChecks }
        if (!status || nextChecks[exerciseId] === status) {
          delete nextChecks[exerciseId]
        } else {
          nextChecks[exerciseId] = status
        }
        return { ...prev, exerciseChecks: nextChecks }
      })
    },
    [updateProgress]
  )

  const getPracticeDraft = useCallback(
    (topicId) => (topicId ? progress.practiceDrafts[topicId] || '' : ''),
    [progress.practiceDrafts]
  )

  const setPracticeDraft = useCallback(
    (topicId, text) => {
      if (!topicId) return
      updateProgress((prev) => {
        const nextDrafts = { ...prev.practiceDrafts }
        if (!text) {
          delete nextDrafts[topicId]
        } else {
          nextDrafts[topicId] = text
        }
        return { ...prev, practiceDrafts: nextDrafts }
      })
    },
    [updateProgress]
  )

  return {
    completedTopics: progress.completedTopics,
    completedCount: Object.keys(progress.completedTopics).length,
    isTopicCompleted,
    toggleTopicCompleted,
    getExerciseStatus,
    setExerciseStatus,
    getPracticeDraft,
    setPracticeDraft,
  }
}
