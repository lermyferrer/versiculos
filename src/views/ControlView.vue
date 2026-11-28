<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { fetchBooks, fetchChapter, searchText, TRANSLATIONS, type Book, type Verse, type SearchResult } from '../services/bolls'
import { BACKGROUNDS } from '../assets/backgrounds'

const translation = ref(TRANSLATIONS[0].code)
const books = ref<Book[]>([])
const bookId = ref<number>()
const bookSearch = ref('')
const chapter = ref<number>()
const verses = ref<Verse[]>([])
const selectedVerses = ref<number[]>([])
const error = ref('')

const selectedBook = computed(() => books.value.find((b) => b.bookid === bookId.value))
const bookName = (id: number) => books.value.find((b) => b.bookid === id)?.name ?? ''

// El input de "Libro" es de texto libre con una lista de sugerencias propia (no
// <datalist> nativo: el navegador no deja cambiarle la fuente ni el fondo blanco).
const showBookSuggestions = ref(false)
const bookSuggestions = computed(() => {
  const q = bookSearch.value.trim().toLowerCase()
  if (!q) return []
  return books.value.filter((b) => b.name.toLowerCase().includes(q)).slice(0, 8)
})

function pickBook(b: Book) {
  bookId.value = b.bookid
  bookSearch.value = b.name
  showBookSuggestions.value = false
}

function hideBookSuggestionsSoon() {
  setTimeout(() => {
    showBookSuggestions.value = false
  }, 150)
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

// Elegir un resultado de "Buscar por texto" también cambia bookId/chapter, lo
// que dispararía estos dos watchers y borraría el versículo recién elegido en
// una carrera de timing (el watcher de chapter hace su propio fetch async).
// Esta bandera los deja en pausa mientras selectSearchResult arma el estado a mano.
let suppressBookOrChapterWatch = false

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
  textSearch.value = ''
  textSearchResults.value = []
  bookSearch.value = bookName(result.book)
  suppressBookOrChapterWatch = true
  bookId.value = result.book
  chapter.value = result.chapter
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

// Select de "Versículo" junto al de Capítulo, como atajo a la lista de abajo.
const selectedVerseNumber = computed({
  get: () => selectedVerses.value[0],
  set: (v: number | undefined) => {
    if (v !== undefined) toggleVerse(v)
  },
})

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
  // Mostrar un versículo estando en el fondo especial vuelve al gradiente por defecto.
  if (hombreIntegralOn.value) {
    hombreIntegralOn.value = false
    backgroundId.value = BACKGROUNDS[0].id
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

const selectableBackgrounds = computed(() => BACKGROUNDS.filter((b) => b.id !== 'hombre-integral'))
const backgroundId = ref(BACKGROUNDS[0].id)
const hombreIntegralOn = ref(false)
const effectiveBackgroundId = computed(() => (hombreIntegralOn.value ? 'hombre-integral' : backgroundId.value))

function syncBackground() {
  window.api.setBackground({ visible: true, backgroundId: effectiveBackgroundId.value })
}

function toggleHombreIntegral() {
  hombreIntegralOn.value = !hombreIntegralOn.value
  // Activar el fondo especial mata el versículo que esté en pantalla.
  if (hombreIntegralOn.value) {
    selectedVerses.value = []
  }
  syncBackground()
}

watch(backgroundId, syncBackground)
</script>

<template>
  <main class="h-screen overflow-y-auto bg-slate-900 text-white p-6 flex flex-col gap-4">
    <div class="flex justify-between items-center">
      <h1 class="text-4xl font-bold">Versículos — Control</h1>
      <div class="flex gap-3 items-end">
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Fondo</span>
          <select v-model="backgroundId" class="bg-slate-800 rounded px-3 py-2">
            <option v-for="b in selectableBackgrounds" :key="b.id" :value="b.id">{{ b.label }}</option>
          </select>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Fondo especial</span>
          <button
            type="button"
            @click="toggleHombreIntegral"
            class="rounded px-4 py-2"
            :class="hombreIntegralOn ? 'bg-blue-700 hover:bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'"
          >
            Hombre Integral: {{ hombreIntegralOn ? 'ON' : 'OFF' }}
          </button>
        </div>
        <div v-if="selectedVerses.length" class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Versículo en pantalla</span>
          <button type="button" @click="hide" class="bg-slate-700 hover:bg-slate-600 rounded px-4 py-2">
            Ocultar
          </button>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-400">Aplicación</span>
          <button type="button" @click="closeApp" class="bg-red-700 hover:bg-red-600 rounded px-4 py-2">Cerrar</button>
        </div>
      </div>
    </div>

    <label class="flex flex-col gap-1">
      Buscar por texto (en toda la Biblia)
      <div class="relative">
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

    <div v-if="textSearch.trim().length >= 3" class="flex flex-col gap-1 max-h-64 overflow-y-auto pr-2">
      <p v-if="searchingText" class="text-sm text-slate-400">Buscando...</p>
      <p v-else-if="!textSearchResults.length" class="text-sm text-slate-400">Sin resultados.</p>
      <button
        v-for="r in textSearchResults.slice(0, 200)"
        :key="r.pk"
        type="button"
        @click="selectSearchResult(r)"
        class="text-left rounded px-3 py-2 bg-slate-800 hover:bg-slate-700"
      >
        <span class="text-slate-400 mr-2">{{ bookName(r.book) }} {{ r.chapter }}:{{ r.verse }}</span
        >{{ r.text.replace(/<[^>]+>/g, '') }}
      </button>
      <p v-if="textSearchResults.length > 200" class="text-xs text-slate-500">
        Mostrando los primeros 200 de {{ textSearchResults.length }} resultados — afiná la búsqueda.
      </p>
    </div>

    <div class="flex gap-3 items-end flex-wrap">
      <label class="flex flex-col gap-1">
        Versión
        <select v-model="translation" class="bg-slate-800 rounded px-3 py-2 w-64">
          <option v-for="t in TRANSLATIONS" :key="t.code" :value="t.code">{{ t.label }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 relative">
        Libro
        <input
          v-model="bookSearch"
          type="text"
          placeholder="Escribí para buscar..."
          class="bg-slate-800 rounded px-3 py-2 w-64"
          @focus="showBookSuggestions = true"
          @blur="hideBookSuggestionsSoon"
        />
        <ul
          v-if="showBookSuggestions && bookSuggestions.length"
          class="absolute top-full left-0 mt-1 w-64 max-h-56 overflow-y-auto bg-slate-800 border border-slate-700 rounded shadow-lg z-10"
        >
          <li v-for="b in bookSuggestions" :key="b.bookid">
            <button
              type="button"
              @mousedown.prevent="pickBook(b)"
              class="w-full text-left px-3 py-2 hover:bg-slate-700"
            >
              {{ b.name }}
            </button>
          </li>
        </ul>
      </label>
      <label class="flex flex-col gap-1">
        Capítulo
        <select v-model.number="chapter" :disabled="!selectedBook" class="bg-slate-800 rounded px-3 py-2 w-28">
          <option :value="undefined" disabled>—</option>
          <option v-for="c in selectedBook?.chapters ?? 0" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1">
        Versículo
        <select v-model.number="selectedVerseNumber" :disabled="!verses.length" class="bg-slate-800 rounded px-3 py-2 w-28">
          <option :value="undefined" disabled>—</option>
          <option v-for="v in verses" :key="v.pk" :value="v.verse">{{ v.verse }}</option>
        </select>
      </label>
    </div>

    <p v-if="error" class="text-red-400">{{ error }}</p>

    <p v-if="verses.length && !loadingVerses" class="text-sm text-slate-400">
      Tocá un versículo para mostrarlo (tocar otro lo reemplaza).
    </p>

    <div class="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto pr-2">
      <div v-if="loadingVerses" class="flex-1 flex items-center justify-center text-xl text-slate-400">
        Cargando versículos...
      </div>
      <template v-else>
        <button
          v-for="v in verses"
          :key="v.pk"
          :id="`verse-${v.verse}`"
          type="button"
          @click="toggleVerse(v.verse)"
          class="text-left rounded px-3 py-2"
          :class="
            selectedVerses.includes(v.verse) ? 'bg-blue-700 font-bold' : 'bg-slate-800 hover:bg-slate-700'
          "
        >
          <span class="text-slate-400 mr-2">{{ v.verse }}</span>{{ v.text.replace(/<[^>]+>/g, '') }}
        </button>
      </template>
    </div>
  </main>
</template>
