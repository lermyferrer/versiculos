<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { fetchBooks, fetchChapter, searchText, TRANSLATIONS, type Book, type Verse, type SearchResult } from '../services/bolls'
import { BACKGROUNDS, DEFAULT_BACKGROUND_ID } from '../assets/backgrounds'
import { bookAbbrev, bookCategoryClass, OLD_TESTAMENT_MAX_BOOKID } from '../assets/bookAbbrev'

const translation = ref(TRANSLATIONS[0].code)
const books = ref<Book[]>([])
const bookId = ref<number>()
const chapter = ref<number>()
const verses = ref<Verse[]>([])
const selectedVerses = ref<number[]>([])
const error = ref('')

// Los fondos con hideLogo ya traen su propio texto/logo: no pueden mezclarse con un versículo encima.
const selectableBackgrounds = computed(() => BACKGROUNDS.filter((b) => !b.hideLogo))
const specialBackgrounds = computed(() => BACKGROUNDS.filter((b) => b.hideLogo))
const backgroundId = ref(DEFAULT_BACKGROUND_ID)
const specialBackgroundId = ref<string | null>(null)
const effectiveBackgroundId = computed(() => specialBackgroundId.value ?? backgroundId.value)

function syncBackground() {
  window.api.setBackground({ visible: true, backgroundId: effectiveBackgroundId.value })
}

watch(backgroundId, syncBackground)
watch(specialBackgroundId, (id) => {
  // Activar un fondo especial mata el versículo que esté en pantalla.
  if (id) selectedVerses.value = []
  syncBackground()
})

const selectedBook = computed(() => books.value.find((b) => b.bookid === bookId.value))
const bookName = (id: number) => books.value.find((b) => b.bookid === id)?.name ?? ''

// Grilla de libros por testamento (abreviados, para que los botones no sean
// largos) en vez de un desplegable/buscador de texto.
const testamentTab = ref<'AT' | 'NT' | 'GROUP'>('AT')
const booksByTestament = computed(() => ({
  AT: books.value.filter((b) => b.bookid <= OLD_TESTAMENT_MAX_BOOKID),
  NT: books.value.filter((b) => b.bookid > OLD_TESTAMENT_MAX_BOOKID),
  GROUP: [] as Book[],
}))

function selectBook(b: Book) {
  bookId.value = b.bookid
}

// Elegir un resultado de "Buscar por texto" o un versículo agrupado también
// cambia bookId/chapter, lo que dispararía los watchers de abajo y borraría el
// versículo recién elegido en una carrera de timing (el watcher de chapter
// hace su propio fetch async). Esta bandera los deja en pausa mientras se
// arma el estado a mano.
let suppressBookOrChapterWatch = false

// "Versículos agrupados": lista armada a mano (ej. el listado que da el
// Pastor) para ir directo a cada uno sin tener que navegar libro/capítulo de
// nuevo. Se guarda en localStorage para que sobreviva a un reinicio de la app.
interface GroupedVerse {
  bookId: number
  chapter: number
  verse: number
}
const GROUP_STORAGE_KEY = 'versiculos.grupo'

function loadGroupedVerses(): GroupedVerse[] {
  try {
    const raw = localStorage.getItem(GROUP_STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const groupedVerses = ref<GroupedVerse[]>(loadGroupedVerses())

watch(
  groupedVerses,
  (list) => {
    localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(list))
  },
  { deep: true },
)

// Toast simple para confirmar acciones silenciosas (agregar/ya existe), sin
// depender de ninguna librería.
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
function showToast(message: string) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2500)
}

function sameVerse(a: GroupedVerse, b: GroupedVerse) {
  return a.bookId === b.bookId && a.chapter === b.chapter && a.verse === b.verse
}

// true si quedó agregado, false si ya estaba.
function commitToGroup(g: GroupedVerse): boolean {
  const exists = groupedVerses.value.some((x) => sameVerse(x, g))
  if (!exists) groupedVerses.value.push(g)
  return !exists
}

function removeFromGroup(index: number) {
  groupedVerses.value.splice(index, 1)
}

function clearGroup() {
  const count = groupedVerses.value.length
  if (!count) return
  groupedVerses.value = []
  showToast(`${count} versículo${count === 1 ? '' : 's'} eliminado${count === 1 ? '' : 's'} del grupo.`)
}

// "Modo agrupar": mientras está activo, tocar un versículo (en la grilla, el
// texto completo, o un resultado de búsqueda) solo lo marca/desmarca para el
// grupo — no lo muestra en el televisor. "Guardar" confirma todo lo marcado
// de una vez; "Cancelar" descarta la selección sin guardar nada.
const groupingMode = ref(false)
const pendingGroup = ref<GroupedVerse[]>([])

function isPending(g: GroupedVerse) {
  return pendingGroup.value.some((p) => sameVerse(p, g))
}

function togglePending(g: GroupedVerse) {
  const i = pendingGroup.value.findIndex((p) => sameVerse(p, g))
  if (i !== -1) pendingGroup.value.splice(i, 1)
  else pendingGroup.value.push(g)
}

function toggleGroupingMode() {
  groupingMode.value = !groupingMode.value
  if (!groupingMode.value) pendingGroup.value = []
}

function onVerseClick(v: number) {
  if (groupingMode.value) {
    if (!bookId.value || !chapter.value) return
    togglePending({ bookId: bookId.value, chapter: chapter.value, verse: v })
    return
  }
  toggleVerse(v)
}

function onSearchResultClick(r: SearchResult) {
  if (groupingMode.value) {
    togglePending({ bookId: r.book, chapter: r.chapter, verse: r.verse })
    return
  }
  selectSearchResult(r)
}

function verseButtonClass(v: number): string {
  if (groupingMode.value) {
    const pending = !!bookId.value && !!chapter.value && isPending({ bookId: bookId.value, chapter: chapter.value, verse: v })
    return pending ? 'bg-amber-600 font-bold' : 'bg-slate-800 hover:bg-slate-700'
  }
  return selectedVerses.value.includes(v) ? 'bg-blue-700 font-bold' : 'bg-slate-800 hover:bg-slate-700'
}

function saveGroup() {
  let added = 0
  for (const g of pendingGroup.value) {
    if (commitToGroup(g)) added++
  }
  const total = pendingGroup.value.length
  showToast(
    added === total
      ? `${added} versículo${added === 1 ? '' : 's'} agregado${added === 1 ? '' : 's'} al grupo.`
      : `${added} nuevo${added === 1 ? '' : 's'}, ${total - added} ya estaba${total - added === 1 ? '' : 'n'} en el grupo.`,
  )
  pendingGroup.value = []
  groupingMode.value = false
}

function cancelGrouping() {
  pendingGroup.value = []
  groupingMode.value = false
}

async function goToGrouped(g: GroupedVerse) {
  const chosen = await fetchChapter(translation.value, g.bookId, g.chapter)
  suppressBookOrChapterWatch = true
  bookId.value = g.bookId
  chapter.value = g.chapter
  // watch(bookId)/watch(chapter) corren en el siguiente microtask, no al
  // instante: hay que esperarlos (ya en silencio) antes de bajar la bandera,
  // si no corren después con la bandera ya en false y pisan la selección.
  await nextTick()
  suppressBookOrChapterWatch = false
  verses.value = chosen
  selectedVerses.value = [g.verse]
}

async function loadBooks() {
  error.value = ''
  try {
    books.value = await fetchBooks(translation.value)
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(loadBooks)

// Cambiar de versión no debe borrar lo que se está transmitiendo: recarga los
// libros y, si hay capítulo elegido, su texto en la nueva versión in situ.
watch(translation, async () => {
  await loadBooks()
  if (!bookId.value || !chapter.value) return
  error.value = ''
  try {
    verses.value = await fetchChapter(translation.value, bookId.value, chapter.value)
  } catch (e) {
    error.value = (e as Error).message
  }
})

watch(bookId, () => {
  if (suppressBookOrChapterWatch) return
  chapter.value = undefined
  verses.value = []
  selectedVerses.value = []
})

const loadingVerses = ref(false)

async function loadChapterVerses() {
  if (!bookId.value || !chapter.value) {
    verses.value = []
    return
  }
  error.value = ''
  loadingVerses.value = true
  try {
    verses.value = await fetchChapter(translation.value, bookId.value, chapter.value)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loadingVerses.value = false
  }
}

watch(chapter, () => {
  if (suppressBookOrChapterWatch) return
  selectedVerses.value = []
  verses.value = []
  loadChapterVerses()
})

// Búsqueda de texto en toda la Biblia (bolls.life /v2/find), con debounce simple.
const textSearch = ref('')
const textSearchResults = ref<SearchResult[]>([])
const searchingText = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(textSearch, (q) => {
  clearTimeout(searchTimer)
  if (q.trim().length < 3) {
    textSearchResults.value = []
    return
  }
  searchTimer = setTimeout(async () => {
    searchingText.value = true
    error.value = ''
    try {
      textSearchResults.value = await searchText(translation.value, q.trim())
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      searchingText.value = false
    }
  }, 400)
})

async function selectSearchResult(result: SearchResult) {
  const chosen = await fetchChapter(translation.value, result.book, result.chapter)
  testamentTab.value = result.book <= OLD_TESTAMENT_MAX_BOOKID ? 'AT' : 'NT'
  suppressBookOrChapterWatch = true
  bookId.value = result.book
  chapter.value = result.chapter
  await nextTick()
  suppressBookOrChapterWatch = false
  verses.value = chosen
  selectedVerses.value = [result.verse]
}

const MAX_VERSES = 1;

function toggleVerse(v: number) {
  // Tocar el versículo que ya está en pantalla no debe quitarlo — para eso está "Ocultar".
  if (selectedVerses.value.includes(v)) return
  while (selectedVerses.value.length >= MAX_VERSES) {
    selectedVerses.value.shift()
  }
  selectedVerses.value.push(v)
}

// Agrupa números consecutivos ("16,17,18,20" -> "16-18,20") para la referencia.
function formatRanges(nums: number[]) {
  const sorted = [...nums].sort((a, b) => a - b)
  const parts: string[] = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i <= sorted.length; i++) {
    const n = sorted[i]
    if (n === prev + 1) {
      prev = n
      continue
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`)
    start = n
    prev = n
  }
  return parts.join(',')
}

const isShowingVerse = ref(false)

// Si el versículo elegido (por select, búsqueda, o clic) queda fuera de la
// vista en la lista de abajo, la desplaza para mostrarlo. Mira "verses" además
// de "selectedVerses" porque en la búsqueda de texto ambos cambian en pasos
// separados (cambia el capítulo y recién después carga la lista) — con
// flush: "post" se dispara ya con el DOM actualizado, sin importar cuál de
// los dos terminó de asentarse último.
watch(
  [selectedVerses, verses],
  () => {
    const v = selectedVerses.value[0]
    if (v === undefined) return
    document.getElementById(`verse-${v}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  },
  { flush: 'post' },
)

const chosenVerses = computed(() =>
  [...selectedVerses.value]
    .sort((a, b) => a - b)
    .map((v) => verses.value.find((verse) => verse.verse === v))
    .filter((v): v is Verse => !!v),
)
const previewReference = computed(
  () => `${selectedBook.value?.name} ${chapter.value}:${formatRanges([...selectedVerses.value].sort((a, b) => a - b))}`,
)

watch(chosenVerses, (chosen) => {
  if (!chosen.length) {
    window.api.sendVerse(null)
    isShowingVerse.value = false
    return
  }
  // Mostrar un versículo estando en un fondo especial vuelve al gradiente por defecto.
  if (specialBackgroundId.value) {
    specialBackgroundId.value = null
    backgroundId.value = DEFAULT_BACKGROUND_ID
    syncBackground()
  }
  window.api.sendVerse({
    reference: previewReference.value,
    version: translation.value,
    verses: chosen.map((v) => ({ number: v.verse, text: v.text.replace(/<[^>]+>/g, '') })),
  })
  isShowingVerse.value = true
})

function hide() {
  selectedVerses.value = []
}

function closeApp() {
  window.api.closeApp()
}

</script>

<template>
  <main class="h-screen overflow-y-auto bg-gradient-to-b from-slate-900 to-slate-950 text-white p-6 flex flex-col gap-4">
    <div class="flex justify-between items-end border-b border-slate-700/70 pb-2">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Control Versículos</h1>
        <p class="text-xl font-semibold text-cyan-400 tracking-wide">CBI NACIDOS DE NUEVO</p>
      </div>
      <div class="flex gap-3 items-end">
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Fondo</span>
          <select v-model="backgroundId" class="h-10 bg-slate-800 rounded px-3">
            <option v-for="b in selectableBackgrounds" :key="b.id" :value="b.id">{{ b.label }}</option>
          </select>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Fondo especial</span>
          <select v-model="specialBackgroundId" class="h-10 bg-slate-800 rounded px-3">
            <option :value="null">Ninguno</option>
            <option v-for="b in specialBackgrounds" :key="b.id" :value="b.id">{{ b.label }}</option>
          </select>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Agrupar versículos</span>
          <div class="flex gap-2">
            <button
              type="button"
              @click="toggleGroupingMode"
              class="h-10 rounded px-3 bg-slate-700 hover:bg-slate-600 flex items-center gap-2 whitespace-nowrap"
            >
              <span>Modo agrupar</span>
              <span class="w-9 h-5 rounded-full relative shrink-0" :class="groupingMode ? 'bg-amber-500' : 'bg-slate-500'">
                <span
                  class="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform"
                  :class="groupingMode ? 'translate-x-4' : ''"
                />
              </span>
            </button>
            <button
              v-if="groupingMode && pendingGroup.length"
              type="button"
              @click="saveGroup"
              class="h-10 rounded px-4 bg-green-700 hover:bg-green-600 whitespace-nowrap"
            >
              Guardar ({{ pendingGroup.length }})
            </button>
            <button
              v-if="groupingMode"
              type="button"
              @click="cancelGrouping"
              class="h-10 rounded px-4 bg-slate-700 hover:bg-slate-600 whitespace-nowrap"
            >
              Cancelar
            </button>
          </div>
        </div>
        <div v-if="selectedVerses.length" class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Versículo en pantalla</span>
          <button type="button" @click="hide" class="h-10 bg-slate-700 hover:bg-slate-600 rounded px-4">
            Ocultar
          </button>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Aplicación</span>
          <button type="button" @click="closeApp" class="h-10 bg-red-700 hover:bg-red-600 rounded px-4">Cerrar</button>
        </div>
      </div>
    </div>

    <div class="flex gap-6 flex-1 min-h-0">
    <div class="w-1/2 flex flex-col gap-4 min-h-0 overflow-y-auto pr-2">
      <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-col gap-3">
        <label class="flex flex-col gap-1 items-center text-center">
          Buscar por texto (en toda la Biblia)
          <div class="relative w-full">
            <input
              v-model="textSearch"
              type="text"
              placeholder="Ej. amor, gracia, salvación..."
              class="bg-slate-800 rounded px-3 py-2 w-full pr-10"
            />
            <button
              v-if="textSearch"
              type="button"
              @click="textSearch = ''"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white px-2"
              aria-label="Limpiar búsqueda"
            >
              ✕
            </button>
          </div>
        </label>

        <div v-if="textSearch.trim().length >= 3" class="flex flex-col gap-1 h-64 overflow-y-auto pr-2">
          <p v-if="searchingText" class="text-sm text-slate-400">Buscando...</p>
          <p v-else-if="!textSearchResults.length" class="text-sm text-slate-400">Sin resultados.</p>
          <button
            v-for="r in textSearchResults.slice(0, 200)"
            :key="r.pk"
            type="button"
            @click="onSearchResultClick(r)"
            class="text-left rounded px-3 py-2"
            :class="groupingMode && isPending({ bookId: r.book, chapter: r.chapter, verse: r.verse }) ? 'bg-amber-600 font-bold' : 'bg-slate-800 hover:bg-slate-700'"
          >
            <span class="text-slate-400 mr-2">{{ bookName(r.book) }} {{ r.chapter }}:{{ r.verse }}</span
            >{{ r.text.replace(/<[^>]+>/g, '') }}
          </button>
          <p v-if="textSearchResults.length > 200" class="text-xs text-slate-500">
            Mostrando los primeros 200 de {{ textSearchResults.length }} resultados — afiná la búsqueda.
          </p>
        </div>
      </div>

      <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-col gap-2">
        <span class="text-xs font-semibold uppercase tracking-wide text-cyan-400">Versión</span>
        <div class="flex gap-2">
          <button
            v-for="t in TRANSLATIONS"
            :key="t.code"
            type="button"
            @click="translation = t.code"
            class="rounded px-4 py-2"
            :class="translation === t.code ? 'bg-blue-700 font-bold' : 'bg-slate-800 hover:bg-slate-700'"
          >
            {{ t.code }}
          </button>
        </div>
      </div>

      <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-col gap-3">
        <div class="flex gap-2 flex-wrap">
          <button
            type="button"
            @click="testamentTab = 'AT'"
            class="rounded px-4 py-2"
            :class="testamentTab === 'AT' ? 'bg-blue-700' : 'bg-slate-800 hover:bg-slate-700'"
          >
            Libros Antiguo Testamento
          </button>
          <button
            type="button"
            @click="testamentTab = 'NT'"
            class="rounded px-4 py-2"
            :class="testamentTab === 'NT' ? 'bg-blue-700' : 'bg-slate-800 hover:bg-slate-700'"
          >
            Libros Nuevo Testamento
          </button>
          <button
            type="button"
            @click="testamentTab = 'GROUP'"
            class="rounded px-4 py-2"
            :class="testamentTab === 'GROUP' ? 'bg-blue-700' : 'bg-slate-800 hover:bg-slate-700'"
          >
            Versículos agrupados ({{ groupedVerses.length }})
          </button>
        </div>

        <div v-if="testamentTab !== 'GROUP'" class="flex flex-wrap gap-2">
          <button
            v-for="b in booksByTestament[testamentTab]"
            :key="b.bookid"
            type="button"
            @click="selectBook(b)"
            class="rounded w-16 h-16 flex items-center justify-center"
            :class="bookId === b.bookid ? 'bg-blue-700 font-bold' : bookCategoryClass(b.bookid)"
          >
            {{ bookAbbrev(b.bookid) }}
          </button>
        </div>

        <div v-else class="flex flex-col gap-2">
          <p v-if="!groupedVerses.length" class="text-sm text-slate-400">
            Todavía no agregaste versículos al grupo — activá "Modo agrupar" para elegirlos.
          </p>
          <button
            v-if="groupedVerses.length"
            type="button"
            @click="clearGroup"
            class="self-start rounded px-4 py-2 bg-red-700 hover:bg-red-600 text-sm cursor-pointer"
          >
            Eliminar todos ({{ groupedVerses.length }})
          </button>
          <div v-for="(g, i) in groupedVerses" :key="i" class="flex items-center gap-2">
            <button
              type="button"
              @click="goToGrouped(g)"
              class="flex-1 text-left rounded px-3 py-2 bg-slate-800 hover:bg-slate-700"
            >
              {{ bookName(g.bookId) }} {{ g.chapter }}:{{ g.verse }}
            </button>
            <button
              type="button"
              @click="removeFromGroup(i)"
              class="text-slate-400 hover:text-white px-2 cursor-pointer"
              aria-label="Quitar del grupo"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      <div v-if="selectedBook && testamentTab !== 'GROUP'" class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-col gap-2">
        <h2 class="text-2xl font-semibold">{{ selectedBook.name }}</h2>
        <p class="text-xs font-semibold uppercase tracking-wide text-cyan-400">Capítulos</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in selectedBook.chapters"
            :key="c"
            type="button"
            @click="chapter = c"
            class="rounded w-12 h-12 flex items-center justify-center"
            :class="chapter === c ? 'bg-blue-700 font-bold' : 'bg-slate-800 hover:bg-slate-700'"
          >
            {{ c }}
          </button>
        </div>
      </div>

      <p v-if="error" class="text-red-400">{{ error }}</p>

      <p v-if="loadingVerses" class="text-sm text-slate-400">Cargando versículos...</p>
      <div v-else-if="chapter && verses.length" class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-col gap-2">
        <p class="text-sm text-slate-400">
          {{ groupingMode ? 'Tocá los versículos que querés agregar al grupo (no se muestran en el televisor)' : 'Tocá un versículo para mostrarlo (tocar otro lo reemplaza)' }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="v in verses"
            :key="v.pk"
            type="button"
            @click="onVerseClick(v.verse)"
            class="rounded w-12 h-12 flex items-center justify-center"
            :class="verseButtonClass(v.verse)"
          >
            {{ v.verse }}
          </button>
        </div>
      </div>
    </div>

    <div class="w-1/2 flex flex-col gap-1 min-h-0 overflow-y-auto pr-2 bg-slate-800/20 border border-slate-700/50 rounded-xl p-3">
      <button
        v-for="v in verses"
        :key="v.pk"
        :id="`verse-${v.verse}`"
        type="button"
        @click="onVerseClick(v.verse)"
        class="text-left rounded px-3 py-2"
        :class="verseButtonClass(v.verse)"
      >
        <span class="text-slate-400 mr-2">{{ v.verse }}</span>{{ v.text.replace(/<[^>]+>/g, '') }}
      </button>
    </div>
    </div>

    <div
      v-if="toast"
      class="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 border border-cyan-600/60 text-white rounded px-4 py-2 shadow-lg z-50"
    >
      {{ toast }}
    </div>
  </main>
</template>
