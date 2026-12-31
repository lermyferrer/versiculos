// Abreviaturas por bookid (estable entre traducciones en bolls.life: 1-39 es
// Antiguo Testamento, 40-66 Nuevo Testamento), para botones cortos en la grilla
// de libros.
export const BOOK_ABBREV: Record<number, string> = {
  1: 'Gn',
  2: 'Éx',
  3: 'Lv',
  4: 'Nm',
  5: 'Dt',
  6: 'Jos',
  7: 'Jue',
  8: 'Rt',
  9: '1S',
  10: '2S',
  11: '1R',
  12: '2R',
  13: '1Cr',
  14: '2Cr',
  15: 'Esd',
  16: 'Neh',
  17: 'Est',
  18: 'Job',
  19: 'Sal',
  20: 'Pr',
  21: 'Ec',
  22: 'Cnt',
  23: 'Is',
  24: 'Jer',
  25: 'Lm',
  26: 'Ez',
  27: 'Dn',
  28: 'Os',
  29: 'Jl',
  30: 'Am',
  31: 'Abd',
  32: 'Jon',
  33: 'Miq',
  34: 'Nah',
  35: 'Hab',
  36: 'Sof',
  37: 'Hag',
  38: 'Zac',
  39: 'Mal',
  40: 'Mt',
  41: 'Mr',
  42: 'Lc',
  43: 'Jn',
  44: 'Hch',
  45: 'Ro',
  46: '1Co',
  47: '2Co',
  48: 'Gá',
  49: 'Ef',
  50: 'Fil',
  51: 'Col',
  52: '1Ts',
  53: '2Ts',
  54: '1Ti',
  55: '2Ti',
  56: 'Tit',
  57: 'Flm',
  58: 'He',
  59: 'Stg',
  60: '1P',
  61: '2P',
  62: '1Jn',
  63: '2Jn',
  64: '3Jn',
  65: 'Jud',
  66: 'Ap',
}

export const OLD_TESTAMENT_MAX_BOOKID = 39

export function bookAbbrev(bookId: number): string {
  return BOOK_ABBREV[bookId] ?? String(bookId)
}

// Agrupa los 66 libros en 6 categorías (no un color por libro) para ubicarlos de un vistazo en
// la grilla sin que se vea recargado. Colores de categoría distintos de los que ya tienen
// significado funcional en el panel: azul = seleccionado, ámbar = pendiente de agrupar,
// verde = guardar, rojo = cerrar/eliminar.
const CATEGORY_CLASSES = [
  { max: 5, cls: 'bg-teal-900/70 hover:bg-teal-800' }, // Ley (Génesis-Deuteronomio)
  { max: 17, cls: 'bg-violet-900/70 hover:bg-violet-800' }, // Históricos (Josué-Ester)
  { max: 22, cls: 'bg-fuchsia-900/70 hover:bg-fuchsia-800' }, // Poéticos (Job-Cantares)
  { max: 39, cls: 'bg-orange-900/70 hover:bg-orange-800' }, // Profetas (Isaías-Malaquías)
  { max: 44, cls: 'bg-rose-900/70 hover:bg-rose-800' }, // Evangelios y Hechos
  { max: 66, cls: 'bg-indigo-900/70 hover:bg-indigo-800' }, // Cartas y Apocalipsis
]

export function bookCategoryClass(bookId: number): string {
  return CATEGORY_CLASSES.find((c) => bookId <= c.max)?.cls ?? 'bg-slate-800 hover:bg-slate-700'
}
