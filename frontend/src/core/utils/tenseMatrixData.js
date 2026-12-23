// Datos estructurados para el Mapa Maestro de los 12 Tiempos Verbales del Inglés

export const ANCHOR_VERBS = [
  { id: 'write', label: 'write (irregular)', detail: 'write · wrote · written' },
  { id: 'study', label: 'study (regular)', detail: 'study · studied · studied' },
  { id: 'work', label: 'work (proceso)', detail: 'work · worked · worked' },
]

export const SENTENCE_FORMS = [
  { id: 'affirmative', symbol: '+', label: 'Afirmativa' },
  { id: 'negative', symbol: '−', label: 'Negativa' },
  { id: 'question', symbol: '?', label: 'Pregunta' },
]

export const ASPECT_ROWS = [
  {
    id: 'simple',
    label: 'Simple',
    summary_es: 'Hechos, rutinas o acciones completas vistas como un todo.',
  },
  {
    id: 'continuous',
    label: 'Continuo',
    summary_es: 'Acciones en desarrollo o temporales en un momento específico.',
  },
  {
    id: 'perfect',
    label: 'Perfecto',
    summary_es: 'Conexión o resultado anterior a un punto de referencia.',
  },
  {
    id: 'perfect_continuous',
    label: 'Perfecto Continuo',
    summary_es: 'Duración acumulada y proceso en marcha hasta un punto.',
  },
]

export const TIME_COLUMNS = [
  { id: 'past', label: 'Pasado', accent: 'text-blue-600 dark:text-blue-400' },
  { id: 'present', label: 'Presente', accent: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'future', label: 'Futuro', accent: 'text-purple-600 dark:text-purple-400' },
]

// 12 tiempos verbales enlazados a las fichas reales de Quick Learn
export const TENSE_MATRIX = {
  simple: {
    past: {
      name: 'Past Simple',
      level: 'A2',
      topicId: 'past-simple',
      cue_es: 'Acción terminada en un tiempo pasado cerrado.',
      formula: {
        affirmative: 'S + V2 (pasado)',
        negative: 'S + did not + V',
        question: 'Did + S + V?',
      },
      timeline: 'past-point',
      examples: {
        write: {
          affirmative: { en: 'She wrote a report yesterday.', es: 'Ella escribió un informe ayer.' },
          negative: { en: "She didn't write a report yesterday.", es: 'Ella no escribió un informe ayer.' },
          question: { en: 'Did she write a report yesterday?', es: '¿Escribió ella un informe ayer?' },
        },
        study: {
          affirmative: { en: 'She studied English yesterday.', es: 'Ella estudió inglés ayer.' },
          negative: { en: "She didn't study English yesterday.", es: 'Ella no estudió inglés ayer.' },
          question: { en: 'Did she study English yesterday?', es: '¿Estudió ella inglés ayer?' },
        },
        work: {
          affirmative: { en: 'She worked late yesterday.', es: 'Ella trabajó hasta tarde ayer.' },
          negative: { en: "She didn't work late yesterday.", es: 'Ella no trabajó hasta tarde ayer.' },
          question: { en: 'Did she work late yesterday?', es: '¿Trabajó ella hasta tarde ayer?' },
        },
      },
    },
    present: {
      name: 'Present Simple',
      level: 'A1',
      topicId: 'present-simple',
      cue_es: 'Rutinas, hábitos, verdades generales y horarios.',
      formula: {
        affirmative: 'S + V (-s/-es)',
        negative: 'S + do/does not + V',
        question: 'Do/Does + S + V?',
      },
      timeline: 'present-habit',
      examples: {
        write: {
          affirmative: { en: 'She writes reports every week.', es: 'Ella escribe informes cada semana.' },
          negative: { en: "She doesn't write reports every week.", es: 'Ella no escribe informes cada semana.' },
          question: { en: 'Does she write reports every week?', es: '¿Escribe ella informes cada semana?' },
        },
        study: {
          affirmative: { en: 'She studies English every day.', es: 'Ella estudia inglés todos los días.' },
          negative: { en: "She doesn't study English every day.", es: 'Ella no estudia inglés todos los días.' },
          question: { en: 'Does she study English every day?', es: '¿Estudia ella inglés todos los días?' },
        },
        work: {
          affirmative: { en: 'She works from home on Fridays.', es: 'Ella trabaja desde casa los viernes.' },
          negative: { en: "She doesn't work from home on Fridays.", es: 'Ella no trabaja desde casa los viernes.' },
          question: { en: 'Does she work from home on Fridays?', es: '¿Trabaja ella desde casa los viernes?' },
        },
      },
    },
    future: {
      name: 'Future Simple',
      level: 'A2',
      topicId: 'future-will-vs-going-to',
      cue_es: 'Decisiones espontáneas, promesas y predicciones.',
      formula: {
        affirmative: 'S + will + V',
        negative: "S + won't + V",
        question: 'Will + S + V?',
      },
      timeline: 'future-point',
      examples: {
        write: {
          affirmative: { en: 'She will write the report tomorrow.', es: 'Ella escribirá el informe mañana.' },
          negative: { en: "She won't write the report tomorrow.", es: 'Ella no escribirá el informe mañana.' },
          question: { en: 'Will she write the report tomorrow?', es: '¿Escribirá ella el informe mañana?' },
        },
        study: {
          affirmative: { en: 'She will study English tomorrow.', es: 'Ella estudiará inglés mañana.' },
          negative: { en: "She won't study English tomorrow.", es: 'Ella no estudiará inglés mañana.' },
          question: { en: 'Will she study English tomorrow?', es: '¿Estudiará ella inglés mañana?' },
        },
        work: {
          affirmative: { en: 'She will work from home tomorrow.', es: 'Ella trabajará desde casa mañana.' },
          negative: { en: "She won't work from home tomorrow.", es: 'Ella no trabajará desde casa mañana.' },
          question: { en: 'Will she work from home tomorrow?', es: '¿Trabajará ella desde casa mañana?' },
        },
      },
    },
  },
  continuous: {
    past: {
      name: 'Past Continuous',
      level: 'A2',
      topicId: 'past-continuous',
      cue_es: 'Acción en curso en un instante del pasado (o interrumpida).',
      formula: {
        affirmative: 'S + was/were + V-ing',
        negative: "S + wasn't/weren't + V-ing",
        question: 'Was/Were + S + V-ing?',
      },
      timeline: 'past-span',
      examples: {
        write: {
          affirmative: { en: 'She was writing a report when I called.', es: 'Ella estaba escribiendo un informe cuando llamé.' },
          negative: { en: "She wasn't writing a report when I called.", es: 'Ella no estaba escribiendo un informe cuando llamé.' },
          question: { en: 'Was she writing a report when I called?', es: '¿Estaba escribiendo un informe cuando llamé?' },
        },
        study: {
          affirmative: { en: 'She was studying at 8 p.m.', es: 'Ella estaba estudiando a las 8 p. m.' },
          negative: { en: "She wasn't studying at 8 p.m.", es: 'Ella no estaba estudiando a las 8 p. m.' },
          question: { en: 'Was she studying at 8 p.m.?', es: '¿Estaba ella estudiando a las 8 p. m.?' },
        },
        work: {
          affirmative: { en: 'She was working when the power went out.', es: 'Ella estaba trabajando cuando se cortó la luz.' },
          negative: { en: "She wasn't working when the power went out.", es: 'Ella no estaba trabajando cuando se cortó la luz.' },
          question: { en: 'Was she working when the power went out?', es: '¿Estaba trabajando cuando se cortó la luz?' },
        },
      },
    },
    present: {
      name: 'Present Continuous',
      level: 'A1',
      topicId: 'present-continuous',
      cue_es: 'Lo que ocurre ahora mismo o en una etapa temporal.',
      formula: {
        affirmative: 'S + am/is/are + V-ing',
        negative: 'S + am/is/are not + V-ing',
        question: 'Am/Is/Are + S + V-ing?',
      },
      timeline: 'present-span',
      examples: {
        write: {
          affirmative: { en: 'She is writing a report right now.', es: 'Ella está escribiendo un informe ahora mismo.' },
          negative: { en: "She isn't writing a report right now.", es: 'Ella no está escribiendo un informe ahora mismo.' },
          question: { en: 'Is she writing a report right now?', es: '¿Está escribiendo un informe ahora mismo?' },
        },
        study: {
          affirmative: { en: 'She is studying English right now.', es: 'Ella está estudiando inglés ahora mismo.' },
          negative: { en: "She isn't studying English right now.", es: 'Ella no está estudiando inglés ahora mismo.' },
          question: { en: 'Is she studying English right now?', es: '¿Está ella estudiando inglés ahora mismo?' },
        },
        work: {
          affirmative: { en: 'She is working on a project right now.', es: 'Ella está trabajando en un proyecto ahora mismo.' },
          negative: { en: "She isn't working on a project right now.", es: 'Ella no está trabajando en un proyecto ahora mismo.' },
          question: { en: 'Is she working on a project right now?', es: '¿Está trabajando en un proyecto ahora mismo?' },
        },
      },
    },
    future: {
      name: 'Future Continuous',
      level: 'B2',
      topicId: 'future-continuous-and-perfect',
      cue_es: 'Acción que estará en progreso en un momento futuro.',
      formula: {
        affirmative: 'S + will be + V-ing',
        negative: "S + won't be + V-ing",
        question: 'Will + S + be + V-ing?',
      },
      timeline: 'future-span',
      examples: {
        write: {
          affirmative: { en: 'She will be writing the report at noon.', es: 'Ella estará escribiendo el informe al mediodía.' },
          negative: { en: "She won't be writing the report at noon.", es: 'Ella no estará escribiendo el informe al mediodía.' },
          question: { en: 'Will she be writing the report at noon?', es: '¿Estará escribiendo el informe al mediodía?' },
        },
        study: {
          affirmative: { en: 'She will be studying at 8 p.m.', es: 'Ella estará estudiando a las 8 p. m.' },
          negative: { en: "She won't be studying at 8 p.m.", es: 'Ella no estará estudiando a las 8 p. m.' },
          question: { en: 'Will she be studying at 8 p.m.?', es: '¿Estará ella estudiando a las 8 p. m.?' },
        },
        work: {
          affirmative: { en: 'She will be working at this time tomorrow.', es: 'Ella estará trabajando mañana a esta hora.' },
          negative: { en: "She won't be working at this time tomorrow.", es: 'Ella no estará trabajando mañana a esta hora.' },
          question: { en: 'Will she be working at this time tomorrow?', es: '¿Estará trabajando mañana a esta hora?' },
        },
      },
    },
  },
  perfect: {
    past: {
      name: 'Past Perfect',
      level: 'B1',
      topicId: 'past-perfect',
      cue_es: 'Hecho completado antes de otro evento pasado.',
      formula: {
        affirmative: 'S + had + V3',
        negative: "S + hadn't + V3",
        question: 'Had + S + V3?',
      },
      timeline: 'past-before-past',
      examples: {
        write: {
          affirmative: { en: 'She had written the report before the meeting.', es: 'Ella había escrito el informe antes de la reunión.' },
          negative: { en: "She hadn't written the report before the meeting.", es: 'Ella no había escrito el informe antes de la reunión.' },
          question: { en: 'Had she written the report before the meeting?', es: '¿Había escrito el informe antes de la reunión?' },
        },
        study: {
          affirmative: { en: 'She had studied before the exam started.', es: 'Ella había estudiado antes de que empezara el examen.' },
          negative: { en: "She hadn't studied before the exam started.", es: 'Ella no había estudiado antes de que empezara el examen.' },
          question: { en: 'Had she studied before the exam started?', es: '¿Había estudiado antes de que empezara el examen?' },
        },
        work: {
          affirmative: { en: 'She had worked there before moving abroad.', es: 'Ella había trabajado allí antes de mudarse al extranjero.' },
          negative: { en: "She hadn't worked there before moving abroad.", es: 'Ella no había trabajado allí antes de mudarse.' },
          question: { en: 'Had she worked there before moving abroad?', es: '¿Había trabajado allí antes de mudarse?' },
        },
      },
    },
    present: {
      name: 'Present Perfect',
      level: 'A2',
      topicId: 'present-perfect',
      cue_es: 'Experiencia o resultado pasado con impacto en el presente.',
      formula: {
        affirmative: 'S + have/has + V3',
        negative: "S + haven't/hasn't + V3",
        question: 'Have/Has + S + V3?',
      },
      timeline: 'past-to-now',
      examples: {
        write: {
          affirmative: { en: 'She has written three reports today.', es: 'Ella ha escrito tres informes hoy.' },
          negative: { en: "She hasn't written the report yet.", es: 'Ella todavía no ha escrito el informe.' },
          question: { en: 'Has she written the report yet?', es: '¿Ya ha escrito ella el informe?' },
        },
        study: {
          affirmative: { en: 'She has studied English for two years.', es: 'Ella ha estudiado inglés durante dos años.' },
          negative: { en: "She hasn't studied English yet.", es: 'Ella todavía no ha estudiado inglés.' },
          question: { en: 'Has she studied English before?', es: '¿Ha estudiado ella inglés antes?' },
        },
        work: {
          affirmative: { en: 'She has worked here since 2022.', es: 'Ella ha trabajado aquí desde 2022.' },
          negative: { en: "She hasn't worked here for long.", es: 'Ella no ha trabajado aquí mucho tiempo.' },
          question: { en: 'Has she worked here since 2022?', es: '¿Ha trabajado aquí desde 2022?' },
        },
      },
    },
    future: {
      name: 'Future Perfect',
      level: 'B2',
      topicId: 'future-continuous-and-perfect',
      cue_es: 'Acción que ya estará completada antes de una fecha futura.',
      formula: {
        affirmative: 'S + will have + V3',
        negative: "S + won't have + V3",
        question: 'Will + S + have + V3?',
      },
      timeline: 'before-future',
      examples: {
        write: {
          affirmative: { en: 'She will have written the report by Friday.', es: 'Ella habrá escrito el informe para el viernes.' },
          negative: { en: "She won't have written the report by Friday.", es: 'Ella no habrá escrito el informe para el viernes.' },
          question: { en: 'Will she have written the report by Friday?', es: '¿Habrá escrito el informe para el viernes?' },
        },
        study: {
          affirmative: { en: 'She will have studied all units by June.', es: 'Ella habrá estudiado todas las unidades para junio.' },
          negative: { en: "She won't have studied all units by June.", es: 'Ella no habrá estudiado todas las unidades para junio.' },
          question: { en: 'Will she have studied all units by June?', es: '¿Habrá estudiado todas las unidades para junio?' },
        },
        work: {
          affirmative: { en: 'She will have worked here for ten years by May.', es: 'Para mayo habrá trabajado aquí diez años.' },
          negative: { en: "She won't have worked here ten years by May.", es: 'Para mayo no habrá cumplido diez años trabajando aquí.' },
          question: { en: 'Will she have worked here ten years by May?', es: '¿Habrá trabajado aquí diez años para mayo?' },
        },
      },
    },
  },
  perfect_continuous: {
    past: {
      name: 'Past Perfect Continuous',
      level: 'B2',
      topicId: 'past-perfect-continuous',
      cue_es: 'Duración de una actividad en curso antes de otro punto pasado.',
      formula: {
        affirmative: 'S + had been + V-ing',
        negative: "S + hadn't been + V-ing",
        question: 'Had + S + been + V-ing?',
      },
      timeline: 'past-duration',
      examples: {
        write: {
          affirmative: { en: 'She had been writing all morning before noon.', es: 'Ella había estado escribiendo toda la mañana antes del mediodía.' },
          negative: { en: "She hadn't been writing for long before noon.", es: 'Ella no había estado escribiendo mucho antes del mediodía.' },
          question: { en: 'Had she been writing all morning before noon?', es: '¿Había estado escribiendo toda la mañana antes del mediodía?' },
        },
        study: {
          affirmative: { en: 'She had been studying for hours before dinner.', es: 'Ella había estado estudiando durante horas antes de cenar.' },
          negative: { en: "She hadn't been studying for long before dinner.", es: 'Ella no había estado estudiando mucho antes de cenar.' },
          question: { en: 'Had she been studying for hours before dinner?', es: '¿Había estado estudiando horas antes de cenar?' },
        },
        work: {
          affirmative: { en: 'She had been working all day before resting.', es: 'Ella había estado trabajando todo el día antes de descansar.' },
          negative: { en: "She hadn't been working all day before resting.", es: 'Ella no había estado trabajando todo el día antes de descansar.' },
          question: { en: 'Had she been working all day before resting?', es: '¿Había estado trabajando todo el día antes de descansar?' },
        },
      },
    },
    present: {
      name: 'Present Perfect Continuous',
      level: 'B1',
      topicId: 'present-perfect-continuous',
      cue_es: 'Actividad iniciada en el pasado que sigue o deja evidencia ahora.',
      formula: {
        affirmative: 'S + have/has been + V-ing',
        negative: "S + haven't/hasn't been + V-ing",
        question: 'Have/Has + S + been + V-ing?',
      },
      timeline: 'duration-to-now',
      examples: {
        write: {
          affirmative: { en: 'She has been writing the report for two hours.', es: 'Ella lleva dos horas escribiendo el informe.' },
          negative: { en: "She hasn't been writing the report for long.", es: 'Ella no lleva mucho tiempo escribiendo el informe.' },
          question: { en: 'Has she been writing the report for two hours?', es: '¿Lleva dos horas escribiendo el informe?' },
        },
        study: {
          affirmative: { en: 'She has been studying English since morning.', es: 'Ella ha estado estudiando inglés desde la mañana.' },
          negative: { en: "She hasn't been studying much lately.", es: 'Ella no ha estado estudiando mucho últimamente.' },
          question: { en: 'Has she been studying English all morning?', es: '¿Ha estado estudiando inglés toda la mañana?' },
        },
        work: {
          affirmative: { en: 'She has been working on it all week.', es: 'Ella ha estado trabajando en ello toda la semana.' },
          negative: { en: "She hasn't been working on it all week.", es: 'Ella no ha estado trabajando en ello toda la semana.' },
          question: { en: 'Has she been working on it all week?', es: '¿Ha estado trabajando en ello toda la semana?' },
        },
      },
    },
    future: {
      name: 'Future Perfect Continuous',
      level: 'B2',
      topicId: 'future-perfect-continuous',
      cue_es: 'Duración acumulada de un proceso al llegar a un punto futuro.',
      formula: {
        affirmative: 'S + will have been + V-ing',
        negative: "S + won't have been + V-ing",
        question: 'Will + S + have been + V-ing?',
      },
      timeline: 'duration-to-future',
      examples: {
        write: {
          affirmative: { en: 'She will have been writing for two hours by 5 p.m.', es: 'Para las 5 p. m. llevará dos horas escribiendo.' },
          negative: { en: "She won't have been writing for two hours by 5 p.m.", es: 'Para las 5 p. m. no llevará dos horas escribiendo.' },
          question: { en: 'Will she have been writing for two hours by 5 p.m.?', es: '¿Llevará dos horas escribiendo para las 5 p. m.?' },
        },
        study: {
          affirmative: { en: 'She will have been studying for three hours by noon.', es: 'Para el mediodía llevará tres horas estudiando.' },
          negative: { en: "She won't have been studying for three hours by noon.", es: 'Para el mediodía no llevará tres horas estudiando.' },
          question: { en: 'Will she have been studying for three hours by noon?', es: '¿Llevará tres horas estudiando para el mediodía?' },
        },
        work: {
          affirmative: { en: 'She will have been working here for five years by July.', es: 'Para julio llevará cinco años trabajando aquí.' },
          negative: { en: "She won't have been working here for five years by July.", es: 'Para julio no llevará cinco años trabajando aquí.' },
          question: { en: 'Will she have been working here for five years by July?', es: '¿Llevará cinco años trabajando aquí para julio?' },
        },
      },
    },
  },
}
