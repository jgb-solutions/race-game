import type { Locale } from '../locales'

/**
 * The passages people race on, per language. Each one is either our own writing (`source: null`)
 * or a public-domain work, named with its author and year. Every passage is listed with its source in
 * docs/TEXTS.md. No Zod here: the practice page imports this list's types.
 *
 * Writing rules, so every passage can be typed on any keyboard:
 * - straight quotes and apostrophes only (typed curly ones still match, see typing.ts);
 * - no em or en dashes, no ellipsis character, no guillemets, no non-breaking spaces;
 * - one space between words, no line breaks, 25 to 70 words.
 */
export type RaceTextSource = { title: string; author: string; year: number }

export type RaceText = {
  /** Stable across releases: a ghost run and a shared link name a passage by it. */
  id: string
  locale: Locale
  text: string
  /** Null for our own writing; otherwise the public-domain work it comes from. */
  source: RaceTextSource | null
}

const PRIDE: RaceTextSource = { title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813 }
const TWO_CITIES: RaceTextSource = { title: 'A Tale of Two Cities', author: 'Charles Dickens', year: 1859 }
const MOBY: RaceTextSource = { title: 'Moby-Dick', author: 'Herman Melville', year: 1851 }
const MISERABLES: RaceTextSource = { title: 'Les Misérables', author: 'Victor Hugo', year: 1862 }
const FONTAINE: RaceTextSource = { title: 'Le Corbeau et le Renard', author: 'Jean de La Fontaine', year: 1668 }
const QUIJOTE: RaceTextSource = { title: 'Don Quijote de la Mancha', author: 'Miguel de Cervantes', year: 1605 }
const RIMAS: RaceTextSource = { title: 'Rimas (LIII)', author: 'Gustavo Adolfo Bécquer', year: 1871 }

export const RACE_TEXTS: readonly RaceText[] = [
  // English: our own.
  {
    id: 'en-night-market',
    locale: 'en',
    source: null,
    text: 'The night market opens when the last bus leaves. Lanterns swing over stalls of grilled corn, cold mangoes and paper kites, and somebody always plays an old radio a little too loud. Nobody is in a hurry, yet every table fills before nine.',
  },
  {
    id: 'en-pit-stop',
    locale: 'en',
    source: null,
    text: 'A good pit stop takes less time than reading this sentence. Four tires come off, four go on, the jack drops and the driver is gone. The crew practices it hundreds of times, because a single slow second can undo a whole race.',
  },
  {
    id: 'en-lighthouse',
    locale: 'en',
    source: null,
    text: 'The keeper climbed one hundred and twelve steps every evening to light the lamp. He counted them out loud, even after thirty years, because he said the stairs liked to be noticed. Ships he would never meet passed safely all night.',
  },
  {
    id: 'en-bread',
    locale: 'en',
    source: null,
    text: 'Bread asks for very little: flour, water, salt and time. The hard part is the waiting. You fold the dough, cover it and walk away, trusting that something slow and invisible is doing the real work while you do nothing at all.',
  },
  {
    id: 'en-rain',
    locale: 'en',
    source: null,
    text: 'When the rain started, the whole street ran for cover except one small boy in yellow boots. He stood in the biggest puddle he could find and jumped, again and again, as if he had been waiting all week for exactly this.',
  },
  {
    id: 'en-orbit',
    locale: 'en',
    source: null,
    text: 'From orbit, a city at night looks like spilled sugar on black velvet. Astronauts say the first thing they notice is how thin the air looks, a pale blue line wrapped around everything anyone has ever loved.',
  },
  // English: public domain.
  {
    id: 'en-pride-prejudice',
    locale: 'en',
    source: PRIDE,
    text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered as the rightful property of some one or other of their daughters.',
  },
  {
    id: 'en-two-cities',
    locale: 'en',
    source: TWO_CITIES,
    text: 'It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness, it was the epoch of belief, it was the epoch of incredulity, it was the season of Light, it was the season of Darkness, it was the spring of hope, it was the winter of despair.',
  },
  {
    id: 'en-moby-dick',
    locale: 'en',
    source: MOBY,
    text: 'Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.',
  },

  // French: our own.
  {
    id: 'fr-night-market',
    locale: 'fr',
    source: null,
    text: "Le marché de nuit ouvre quand le dernier bus s'en va. Des lanternes se balancent au-dessus des étals de maïs grillé, de mangues fraîches et de cerfs-volants en papier, et quelqu'un fait toujours jouer une vieille radio un peu trop fort.",
  },
  {
    id: 'fr-pit-stop',
    locale: 'fr',
    source: null,
    text: "Un bon arrêt au stand dure moins longtemps que la lecture de cette phrase. Quatre pneus partent, quatre arrivent, le cric retombe et la voiture est déjà loin. L'équipe le répète des centaines de fois, car une seule seconde perdue peut ruiner toute une course.",
  },
  {
    id: 'fr-lighthouse',
    locale: 'fr',
    source: null,
    text: "Chaque soir, le gardien montait cent douze marches pour allumer la lampe. Il les comptait à voix haute, même après trente ans, parce que l'escalier, disait-il, aimait qu'on le remarque. Des navires qu'il ne verrait jamais passaient la nuit sans danger.",
  },
  {
    id: 'fr-bread',
    locale: 'fr',
    source: null,
    text: "Le pain demande très peu de choses : de la farine, de l'eau, du sel et du temps. Le plus difficile, c'est d'attendre. On plie la pâte, on la couvre et on s'éloigne, en sachant que quelque chose de lent et d'invisible fait le vrai travail.",
  },
  {
    id: 'fr-rain',
    locale: 'fr',
    source: null,
    text: "Quand la pluie a commencé, toute la rue a couru se mettre à l'abri, sauf un petit garçon en bottes jaunes. Il a choisi la plus grande flaque et il a sauté, encore et encore, comme s'il avait attendu toute la semaine ce moment précis.",
  },
  {
    id: 'fr-orbit',
    locale: 'fr',
    source: null,
    text: "Vue de l'orbite, une ville la nuit ressemble à du sucre renversé sur du velours noir. Les astronautes racontent que la première chose qu'ils remarquent, c'est la finesse de l'air, une mince ligne bleue autour de tout ce que nous aimons.",
  },
  // French: public domain.
  {
    id: 'fr-miserables',
    locale: 'fr',
    source: MISERABLES,
    text: "En 1815, M. Charles-François-Bienvenu Myriel était évêque de Digne. C'était un vieillard d'environ soixante-quinze ans ; il occupait le siège de Digne depuis 1806.",
  },
  {
    id: 'fr-corbeau-renard',
    locale: 'fr',
    source: FONTAINE,
    text: "Maître Corbeau, sur un arbre perché, tenait en son bec un fromage. Maître Renard, par l'odeur alléché, lui tint à peu près ce langage : Hé ! bonjour, Monsieur du Corbeau. Que vous êtes joli ! que vous me semblez beau !",
  },

  // Spanish: our own.
  {
    id: 'es-night-market',
    locale: 'es',
    source: null,
    text: 'El mercado nocturno abre cuando se va el último autobús. Los faroles se mecen sobre puestos de maíz asado, mangos fríos y cometas de papel, y siempre hay alguien que pone una radio vieja un poco demasiado alta.',
  },
  {
    id: 'es-pit-stop',
    locale: 'es',
    source: null,
    text: 'Una buena parada en boxes dura menos que leer esta frase. Salen cuatro neumáticos, entran cuatro, el gato baja y el coche ya se ha ido. El equipo lo practica cientos de veces, porque un solo segundo lento puede arruinar toda una carrera.',
  },
  {
    id: 'es-lighthouse',
    locale: 'es',
    source: null,
    text: 'Cada tarde, el farero subía ciento doce escalones para encender la lámpara. Los contaba en voz alta, incluso después de treinta años, porque decía que a la escalera le gustaba que la notaran. Barcos que nunca conocería pasaban seguros toda la noche.',
  },
  {
    id: 'es-bread',
    locale: 'es',
    source: null,
    text: 'El pan pide muy poco: harina, agua, sal y tiempo. Lo difícil es esperar. Doblas la masa, la cubres y te alejas, confiando en que algo lento e invisible está haciendo el verdadero trabajo mientras tú no haces nada.',
  },
  {
    id: 'es-rain',
    locale: 'es',
    source: null,
    text: 'Cuando empezó a llover, toda la calle corrió a refugiarse menos un niño con botas amarillas. Eligió el charco más grande que encontró y saltó, una y otra vez, como si hubiera esperado toda la semana justo este momento.',
  },
  {
    id: 'es-orbit',
    locale: 'es',
    source: null,
    text: 'Desde la órbita, una ciudad de noche parece azúcar derramada sobre terciopelo negro. Los astronautas cuentan que lo primero que notan es lo fino que se ve el aire, una delgada línea azul alrededor de todo lo que queremos.',
  },
  // Spanish: public domain.
  {
    id: 'es-quijote',
    locale: 'es',
    source: QUIJOTE,
    text: 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor.',
  },
  {
    id: 'es-golondrinas',
    locale: 'es',
    source: RIMAS,
    text: 'Volverán las oscuras golondrinas en tu balcón sus nidos a colgar, y otra vez con el ala a sus cristales jugando llamarán. Pero aquellas que el vuelo refrenaban tu hermosura y mi dicha a contemplar, aquellas que aprendieron nuestros nombres, esas no volverán.',
  },
]

/** The passages in one language. */
export function textsFor(locale: Locale): RaceText[] {
  return RACE_TEXTS.filter((text) => text.locale === locale)
}

/** A passage by id, in any language, or undefined. */
export function textById(id: string): RaceText | undefined {
  return RACE_TEXTS.find((text) => text.id === id)
}

/**
 * A passage in the language, picked by `random` (0 ≤ random < 1), never `avoid` when there's
 * another, so "Race again" brings a new text.
 */
export function pickText(locale: Locale, random: number, avoid?: string): RaceText {
  const all = textsFor(locale)
  const choices = all.length > 1 ? all.filter((text) => text.id !== avoid) : all
  const picked = choices[Math.min(choices.length - 1, Math.floor(random * choices.length))]
  if (!picked) throw new Error(`no race texts for ${locale}`)
  return picked
}
