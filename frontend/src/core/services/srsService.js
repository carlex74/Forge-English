import { API_URL } from '../../config/api'

export const fetchSrsStats = async (days = 14) => {
  const res = await fetch(`${API_URL}/srs/stats?days=${days}`)
  if (!res.ok) throw new Error('Error al cargar estadísticas SRS')
  return res.json()
}

export const fetchSrsDue = async (limit = 20) => {
  const res = await fetch(`${API_URL}/srs/due?limit=${limit}`)
  if (!res.ok) throw new Error('Error al cargar palabras pendientes')
  return res.json()
}

export const fetchSrsVocabulary = async ({ status = 'all', search = '', skip = 0, limit = 50 } = {}) => {
  const params = new URLSearchParams()
  if (status && status !== 'all') params.set('status', status)
  if (search) params.set('search', search)
  params.set('skip', String(skip))
  params.set('limit', String(limit))

  const res = await fetch(`${API_URL}/srs/vocabulary?${params.toString()}`)
  if (!res.ok) throw new Error('Error al cargar vocabulario SRS')
  return res.json()
}
