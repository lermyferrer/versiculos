import azul from './fondo-azul.jpg'
import azul2 from './fondo-azul-2.jpg'
import zul3 from './fondo-zul-3.jpg'
import humo from './fondo-humo.png'
import hombreIntegral from './Hombre integral.jpg'
import bienvenida1 from './Bienvenida 1.jpg'
import bienvenida2 from './Bienvenida 2.jpg'

export interface Background {
  id: string
  label: string
  kind: 'image' | 'gradient'
  src?: string
  // Para imágenes que ya traen su propio logo/texto, evita duplicar el logo flotante de la app.
  hideLogo?: boolean
}

export const BACKGROUNDS: Background[] = [
  { id: 'gradiente', label: 'Gradiente azul', kind: 'gradient' },
  { id: 'azul-2', label: 'Azul 2', kind: 'image', src: azul2 },
  { id: 'azul', label: 'Azul', kind: 'image', src: azul },
  { id: 'zul-3', label: 'Azul 3', kind: 'image', src: zul3 },
  { id: 'humo', label: 'Humo', kind: 'image', src: humo },
  { id: 'hombre-integral', label: 'El Hombre Integral', kind: 'image', src: hombreIntegral, hideLogo: true },
  { id: 'bienvenida-1', label: 'Bienvenida 1', kind: 'image', src: bienvenida1, hideLogo: true },
  { id: 'bienvenida-2', label: 'Bienvenida 2', kind: 'image', src: bienvenida2, hideLogo: true },
]

export const DEFAULT_BACKGROUND_ID = 'zul-3'
