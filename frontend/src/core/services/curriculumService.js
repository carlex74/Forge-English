// Servicio de acceso a la base curricular de Quick Learn (100 fichas pedagógicas completas)
// Soporta carga diferida (dynamic import) para optimizar el bundle de Vite

let curriculumCache = null

export const CATEGORY_METADATA = {
  all: { label: 'Todos los Temas', icon: 'Sparkles', color: 'amber' },
  verbs: { label: 'Tiempos y Verbos', icon: 'Clock', color: 'emerald' },
  sentences: { label: 'Estructura Oracional', icon: 'Layout', color: 'blue' },
  adjectives: { label: 'Adjetivos y Orden', icon: 'Palette', color: 'rose' },
  conditionals: { label: 'Condicionales', icon: 'GitFork', color: 'purple' },
  passive_reported: { label: 'Voz Pasiva y Relatada', icon: 'MessageSquare', color: 'indigo' },
  prepositions: { label: 'Preposiciones', icon: 'Compass', color: 'teal' },
  pronouns: { label: 'Pronombres', icon: 'Users', color: 'cyan' },
  connectors: { label: 'Conectores', icon: 'Link', color: 'amber' },
  nouns: { label: 'Sustantivos y Artículos', icon: 'Layers', color: 'blue' },
  vocabulary: { label: 'Vocabulario', icon: 'BookOpen', color: 'emerald' },
  writing: { label: 'Redacción y Ensayos', icon: 'FileText', color: 'purple' },
  speaking: { label: 'Expresión Oral', icon: 'Mic', color: 'rose' },
  reading: { label: 'Lectura Crítica', icon: 'BookMarked', color: 'indigo' },
  pronunciation: { label: 'Pronunciación', icon: 'Volume2', color: 'amber' },
  pragmatics: { label: 'Pragmática y Cortesía', icon: 'Award', color: 'teal' },
  semantics: { label: 'Semántica y Matices', icon: 'HelpCircle', color: 'cyan' },
  listening: { label: 'Comprensión Auditiva', icon: 'Headphones', color: 'emerald' },
  literacy: { label: 'Alfabetización', icon: 'CheckCircle2', color: 'blue' },
  mediation: { label: 'Mediación', icon: 'Share2', color: 'purple' },
  sociolinguistics: { label: 'Sociolingüística', icon: 'Globe', color: 'indigo' },
  learning: { label: 'Estrategias de Aprendizaje', icon: 'GraduationCap', color: 'amber' },
}

export const CATEGORY_GROUPS = [
  {
    id: 'all',
    label: 'Todas',
    categories: [],
  },
  {
    id: 'grammar',
    label: 'Gramática',
    categories: [
      'verbs',
      'sentences',
      'adjectives',
      'conditionals',
      'passive_reported',
      'prepositions',
      'pronouns',
      'connectors',
      'nouns',
    ],
  },
  {
    id: 'vocabulary',
    label: 'Vocabulario y Matices',
    categories: ['vocabulary', 'semantics', 'pragmatics', 'sociolinguistics'],
  },
  {
    id: 'skills',
    label: 'Habilidades',
    categories: ['speaking', 'listening', 'reading', 'writing', 'pronunciation'],
  },
  {
    id: 'strategy',
    label: 'Estudio y Mediación',
    categories: ['learning', 'literacy', 'mediation'],
  },
]

export const PITFALL_KIND_METADATA = {
  grammar: { label: 'Error gramatical', isError: true, tone: 'rose' },
  standard_usage: { label: 'Uso no estándar', isError: true, tone: 'rose' },
  collocation: { label: 'Colocación poco natural', isError: false, tone: 'amber' },
  naturalness: { label: 'Opción más natural', isError: false, tone: 'amber' },
  meaning: { label: 'Cambio de significado', isError: false, tone: 'blue' },
  interpretation: { label: 'Interpretación / contexto', isError: false, tone: 'blue' },
  scope: { label: 'Alcance / matiz', isError: false, tone: 'blue' },
  pragmatics: { label: 'Cortesía y registro', isError: false, tone: 'purple' },
  style: { label: 'Estilo y tono', isError: false, tone: 'purple' },
  variation: { label: 'Variedad / registro', isError: false, tone: 'indigo' },
  pronunciation: { label: 'Pronunciación', isError: false, tone: 'teal' },
  cohesion: { label: 'Cohesión textual', isError: false, tone: 'indigo' },
  writing: { label: 'Claridad al escribir', isError: false, tone: 'indigo' },
  interaction: { label: 'Interacción oral', isError: false, tone: 'teal' },
  listening: { label: 'Comprensión auditiva', isError: false, tone: 'teal' },
  comprehension: { label: 'Comprensión', isError: false, tone: 'blue' },
  mediation: { label: 'Mediación', isError: false, tone: 'purple' },
  reference: { label: 'Referencia', isError: false, tone: 'indigo' },
  reasoning: { label: 'Precisión lógica', isError: false, tone: 'blue' },
  assessment: { label: 'Evaluación', isError: false, tone: 'amber' },
  learning: { label: 'Estrategia de estudio', isError: false, tone: 'amber' },
}

export const STUDY_TRACKS = [
  {
    id: 'survival-a1',
    title: 'Supervivencia en 7 temas',
    subtitle: 'Las bases mínimas para construir oraciones, preguntar y comunicarte desde cero.',
    levelRange: 'A1',
    accent: 'emerald',
    topicIds: [
      'sentence-order-svo',
      'be-present',
      'pronouns-matrix',
      'present-simple',
      'question-formation-qasv',
      'prepositions-pyramid-in-on-at',
      'everyday-interaction',
    ],
  },
  {
    id: 'tenses-core',
    title: 'Domina los tiempos verbales',
    subtitle: 'Recorrido progresivo por presente, pasado, futuro y perfectos clave.',
    levelRange: 'A1–B1',
    accent: 'blue',
    topicIds: [
      'present-simple',
      'present-continuous',
      'past-simple',
      'past-continuous',
      'future-will-vs-going-to',
      'present-perfect',
      'perfect-vs-past',
      'past-perfect',
    ],
  },
  {
    id: 'spanish-traps',
    title: 'Errores típicos desde el español',
    subtitle: 'Make vs. do, preguntas sin do/did, preposiciones fijas, used to y falsos amigos.',
    levelRange: 'A1–B1',
    accent: 'amber',
    topicIds: [
      'spelling-and-endings-s-ed-ing',
      'make-vs-do',
      'subject-vs-object-questions',
      'say-tell-speak-talk',
      'common-verb-adjective-prepositions',
      'false-friends',
      'used-to-be-used-to-get-used-to',
      'confusing-verb-pairs',
    ],
  },
  {
    id: 'key-contrasts',
    title: 'Duelos clave: ¿cuál uso?',
    subtitle: 'Resuelve de una vez still/yet/already, -ed/-ing, for/since, on/in time y get.',
    levelRange: 'A2–B1',
    accent: 'indigo',
    topicIds: [
      'still-yet-already-just',
      'adjectives-ed-vs-ing',
      'gerunds-infinitives-basic',
      'state-action-verbs',
      'time-prepositions-duration',
      'time-expressions-on-in-time-end',
      'get-core-meanings',
    ],
  },
  {
    id: 'natural-b2',
    title: 'Suena más natural en B2+',
    subtitle: 'Lógica de phrasal verbs, habla enlazada, modales pasados y registro.',
    levelRange: 'B2–C1',
    accent: 'purple',
    topicIds: [
      'phrasal-verb-particles-logic',
      'connected-speech',
      'modal-perfects',
      'mixed-conditionals-wish',
      'causatives',
      'hedging-stance',
      'register-politeness',
    ],
  },
]

export const LEVEL_METADATA = {
  all: { id: 'all', label: 'Todos los Niveles', badge: 'A1 - C2' },
  A1: { id: 'A1', label: 'A1 - Principiante', badge: 'A1', desc: 'Presentación personal y estructuras inmediatas' },
  A2: { id: 'A2', label: 'A2 - Básico', badge: 'A2', desc: 'Intercambios cotidianos, pasado simple y planes' },
  B1: { id: 'B1', label: 'B1 - Pre-intermedio', badge: 'B1', desc: 'Experiencias pasadas conectadas y razones' },
  B2: { id: 'B2', label: 'B2 - Intermedio Alto', badge: 'B2', desc: 'Posturas, contrastes de tiempo y modalidad' },
  C1: { id: 'C1', label: 'C1 - Avanzado', badge: 'C1', desc: 'Registro formal, flexibilidad y matices sutiles' },
  C2: { id: 'C2', label: 'C2 - Maestría', badge: 'C2', desc: 'Precisión estilística, perspectiva y reformulación' },
}

// Mapeo de alias para compatibilidad retroactiva con URLs previas
const TOPIC_ALIASES = {
  'sentence-structure': 'sentence-order-svo',
  'adjective-order': 'adjective-order-osascomp',
  'verb-tenses': 'present-simple',
  'comparative-superlative': 'comparatives-and-superlatives',
  'pronouns': 'pronouns-matrix',
  'prepositions-time-place': 'prepositions-pyramid-in-on-at',
  'connectors-linkers': 'connectors-basic-addition-contrast',
}

/**
 * Carga perezosa del currículo completo (100 fichas, 200 actividades, tablas léxicas)
 */
export async function getCurriculumData() {
  if (!curriculumCache) {
    const raw = await import('../../data/quickLearnCurriculum.json')
    curriculumCache = raw.default || raw
  }
  return curriculumCache
}

/**
 * Obtiene todas las fichas ordenadas con índices rápidos de búsqueda
 */
export async function getAllTopics() {
  const data = await getCurriculumData()
  return data.topics || []
}

/**
 * Obtiene el mapa de roles gramaticales y sus colores
 */
export async function getGrammarRoles() {
  const data = await getCurriculumData()
  return data.roles || {}
}

/**
 * Obtiene los niveles MCER con sus descriptores y objetivos
 */
export async function getCurriculumLevels() {
  const data = await getCurriculumData()
  return data.levels || []
}

/**
 * Obtiene las tablas de referencia rápida (94 irregulares, 20 phrasal verbs, 18 dominios, glosario)
 */
export async function getReferenceData() {
  const data = await getCurriculumData()
  return data.reference || {}
}

/**
 * Clasifica un verbo irregular según su patrón mnemotécnico (A-A-A, A-B-B, A-B-A, A-B-C)
 */
export function classifyIrregularPattern(verb) {
  if (!verb) return 'A-B-C'
  const norm = (s) => (s || '').split('/')[0].trim().toLowerCase()
  const base = norm(verb.base)
  const past = norm(verb.past)
  const part = norm(verb.participle)

  if (base === past && past === part) return 'A-A-A'
  if (past === part) return 'A-B-B'
  if (base === part) return 'A-B-A'
  return 'A-B-C'
}

/**
 * Busca una ficha por su ID canónico o alias
 */
export async function getTopicById(id) {
  if (!id) return null
  const data = await getCurriculumData()
  const canonicalId = TOPIC_ALIASES[id] || id

  let topic = data.topics.find((t) => t.id === canonicalId)
  if (!topic) {
    // Intenta buscar por slug parcial o término clave
    topic = data.topics.find((t) => t.id.includes(canonicalId) || canonicalId.includes(t.id))
  }
  return topic || null
}

/**
 * Obtiene las actividades de repaso asociadas a una ficha
 */
export async function getTopicExercises(topicId) {
  if (!topicId) return []
  const data = await getCurriculumData()
  const canonicalId = TOPIC_ALIASES[topicId] || topicId
  return (data.exercises || []).filter((ex) => ex.topic_id === canonicalId)
}

/**
 * Obtiene una ruta guiada por ID y la navegación anterior/siguiente dentro de esa ruta
 */
export async function getTrackNavigation(trackId, topicId) {
  if (!trackId) return null
  const track = STUDY_TRACKS.find((tr) => tr.id === trackId)
  if (!track) return null

  const data = await getCurriculumData()
  const topics = data.topics || []
  const canonicalId = TOPIC_ALIASES[topicId] || topicId
  const index = track.topicIds.indexOf(canonicalId)
  if (index === -1) return null

  const findTopic = (id) => (id ? topics.find((t) => t.id === id) || null : null)
  return {
    track,
    step: index + 1,
    totalSteps: track.topicIds.length,
    prevTopic: index > 0 ? findTopic(track.topicIds[index - 1]) : null,
    nextTopic: index < track.topicIds.length - 1 ? findTopic(track.topicIds[index + 1]) : null,
  }
}

/**
 * Obtiene el tema anterior y siguiente en la secuencia pedagógica
 */
export async function getAdjacentTopics(topicId) {
  const data = await getCurriculumData()
  const canonicalId = TOPIC_ALIASES[topicId] || topicId
  const index = data.topics.findIndex((t) => t.id === canonicalId)

  if (index === -1) return { prevTopic: null, nextTopic: null }

  return {
    prevTopic: index > 0 ? data.topics[index - 1] : null,
    nextTopic: index < data.topics.length - 1 ? data.topics[index + 1] : null,
  }
}

/**
 * Resuelve metadatos ligeros de una lista de IDs de tópicos (útil para prerrequisitos)
 */
export async function getTopicsByIds(ids = []) {
  if (!ids || ids.length === 0) return []
  const data = await getCurriculumData()
  const topics = data.topics || []
  return ids
    .map((id) => {
      const canonicalId = TOPIC_ALIASES[id] || id
      return topics.find((t) => t.id === canonicalId)
    })
    .filter(Boolean)
    .map((t) => ({
      id: t.id,
      title_en: t.title_en,
      title_es: t.title_es,
      level: t.level,
      sequence: t.sequence,
    }))
}

/**
 * Obtiene la posición de una ficha dentro de su nivel MCER
 */
export async function getTopicLevelPosition(topicId) {
  if (!topicId) return null
  const data = await getCurriculumData()
  const canonicalId = TOPIC_ALIASES[topicId] || topicId
  const topics = data.topics || []
  const target = topics.find((t) => t.id === canonicalId)
  if (!target) return null

  const sameLevel = topics.filter((t) => t.level === target.level)
  const indexInLevel = sameLevel.findIndex((t) => t.id === target.id)
  return {
    level: target.level,
    position: indexInLevel + 1,
    totalInLevel: sameLevel.length,
    globalSequence: target.sequence || topics.indexOf(target) + 1,
    totalTopics: topics.length,
  }
}

/**
 * Filtra tópicos por nivel, categoría y término de búsqueda
 */
export async function searchTopics({ level = 'all', category = 'all', query = '' }) {
  const topics = await getAllTopics()
  const cleanQuery = query.trim().toLowerCase()

  return topics.filter((topic) => {
    const matchesLevel = level === 'all' || topic.level === level
    const matchesCategory = category === 'all' || topic.category === category

    if (!cleanQuery) return matchesLevel && matchesCategory

    const matchesQuery =
      topic.title_en?.toLowerCase().includes(cleanQuery) ||
      topic.title_es?.toLowerCase().includes(cleanQuery) ||
      topic.formula?.toLowerCase().includes(cleanQuery) ||
      topic.summary_es?.toLowerCase().includes(cleanQuery) ||
      topic.search_terms?.some((term) => term.toLowerCase().includes(cleanQuery)) ||
      topic.signals?.some((sig) => sig.toLowerCase().includes(cleanQuery)) ||
      topic.examples?.some(
        (ex) =>
          ex.en?.toLowerCase().includes(cleanQuery) ||
          ex.es?.toLowerCase().includes(cleanQuery)
      )

    return matchesLevel && matchesCategory && matchesQuery
  })
}
