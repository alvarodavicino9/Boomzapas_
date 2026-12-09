import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/format'
import { Reveal } from '@/components/ui/Reveal'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Stars } from '@/components/ui/Stars'
import { ProductImage } from '@/components/catalog/ProductImage'
import { useProductos } from '@/context/ProductsContext'
import { rutaProducto, slugify } from '@/lib/slug'
import { ReviewDialog } from './ReviewDialog'
import { quitarResena, useResenasLocales, type Resena } from '@/lib/resenas'
import type { Producto } from '@/types'

/** Cuántas se ven de entrada en la compu (después, "Ver más"). */
const PASO = 6
/** Desde cuántos caracteres la reseña se corta con "Leer más". */
const LARGA = 230

const iniciales = (user: string) => {
  const limpio = user.replace(/^@/, '').replace(/[._-]+/g, ' ').trim()
  const partes = limpio.split(/\s+/).filter(Boolean)
  const ini = partes.length > 1 ? partes[0][0] + partes[1][0] : limpio.slice(0, 2)
  return ini.toUpperCase() || '·'
}

/** Color propio de cada persona (siempre el mismo para el mismo nombre), dentro de la gama cálida de la marca. */
const tono = (user: string) => {
  let h = 0
  for (const c of user) h = (h * 31 + c.charCodeAt(0)) % 360
  return [350, 8, 18, 28, 336, 0][h % 6]
}

/** Saca las comillas que a veces vienen pegadas al texto. */
const limpiarTexto = (t: string) => t.trim().replace(/^["“”«']+|["“”»']+$/g, '').trim()

const relativo = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })
function hace(fecha?: string) {
  if (!fecha) return ''
  const dias = Math.round((Date.parse(fecha) - Date.now()) / 86_400_000)
  if (Number.isNaN(dias)) return ''
  if (dias > -1) return 'Hoy'
  if (dias > -7) return relativo.format(dias, 'day')
  if (dias > -30) return relativo.format(Math.round(dias / 7), 'week')
  if (dias > -365) return relativo.format(Math.round(dias / 30), 'month')
  return relativo.format(Math.round(dias / 365), 'year')
}

/** Busca la zapatilla de la reseña en el catálogo (sólo si no hay dudas de cuál es). */
function buscarModelo(modelo: string | undefined, productos: Producto[]): Producto | undefined {
  if (!modelo) return undefined
  const m = slugify(modelo)
  if (m.length < 4) return undefined
  const exacto = productos.find((p) => slugify(p.nombre) === m)
  if (exacto) return exacto
  const candidatos = productos.filter((p) => {
    const s = slugify(p.nombre)
    return s.includes(m) || m.includes(s)
  })
  return candidatos.length === 1 ? candidatos[0] : undefined
}

function Avatar({ user }: { user: string }) {
  const h = tono(user)
  return (
    <span
      aria-hidden="true"
      className="relative grid size-11 shrink-0 place-items-center rounded-full text-[13px] font-bold tracking-wide text-white shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6)]"
      style={{ background: `linear-gradient(140deg, hsl(${h} 80% 58%), hsl(${(h + 340) % 360} 70% 32%))` }}
    >
      {iniciales(user)}
      <span className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/25" />
    </span>
  )
}

function Tarjeta({ r, producto }: { r: Resena; producto?: Producto }) {
  const [abierta, setAbierta] = useState(false)
  const texto = limpiarTexto(r.text)
  const larga = texto.length > LARGA
  const cuando = hace(r.fecha)

  return (
    <figure
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-[22px] border p-6 transition-[transform,border-color,box-shadow] duration-300 sm:p-7',
        'bg-[linear-gradient(165deg,rgb(var(--bz-glow,150_12_20)/0.10),transparent_42%),var(--bz-card)]',
        'shadow-[0_1px_0_rgb(255_255_255/0.05)_inset,0_22px_44px_-30px_rgb(0_0_0/0.9)]',
        r.pendiente ? 'border-dashed border-control' : 'border-line hover:-translate-y-1 hover:border-accent/45',
      )}
    >
      {/* brillo que aparece al pasar el mouse */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-accent/20 opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100"
      />
      {/* comilla gigante de fondo */}
      <span aria-hidden="true" className="font-display pointer-events-none absolute -top-4 right-5 select-none text-[110px] font-extrabold leading-none text-accent/[0.09]">
        ”
      </span>

      <div className="relative flex items-center gap-2.5 pr-14">
        {r.rating ? <Stars value={r.rating} size={15} /> : null}
        {r.pendiente ? (
          <span className="rounded-full border border-control px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-index">En revisión</span>
        ) : (
          cuando && (
            <span className="text-[12px] text-index">
              {r.rating ? '· ' : ''}
              {cuando}
            </span>
          )
        )}
      </div>

      <blockquote className="relative mt-4 flex-1">
        <p className={cn('text-[15px] leading-[1.7] text-ink/90', larga && !abierta && 'line-clamp-6')}>{texto}</p>
        {larga && (
          <button
            type="button"
            onClick={() => setAbierta((a) => !a)}
            className="mt-2 text-[13px] font-semibold text-accent-soft hover:text-ink"
            aria-expanded={abierta}
          >
            {abierta ? 'Leer menos' : 'Leer más'}
          </button>
        )}
      </blockquote>

      <figcaption className="relative mt-6 flex items-center gap-3 border-t border-line pt-5">
        <Avatar user={r.user} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold leading-5">{r.user}</span>
          {producto ? (
            <Link
              to={rutaProducto(producto)}
              className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] text-index hover:text-ink"
              title={`Ver ${producto.nombre}`}
            >
              <span className="truncate">Compró {producto.nombre}</span>
              <Icon name="arrow" size={12} className="shrink-0 opacity-70" />
            </Link>
          ) : r.model ? (
            <span className="mt-0.5 block truncate text-[12.5px] text-index">Compró {r.model}</span>
          ) : (
            <span className="mt-0.5 block text-[12.5px] text-index">Cliente de Boom Zapas</span>
          )}
        </span>
        {producto && (
          <Link
            to={rutaProducto(producto)}
            aria-label={`Ver ${producto.nombre}`}
            className="size-12 shrink-0 overflow-hidden rounded-xl border border-line transition-transform group-hover:scale-105"
          >
            <ProductImage src={producto.imagenes[0]} alt="" sizes="48px" className="size-full" />
          </Link>
        )}
      </figcaption>

      {r.pendiente && (
        <p className="relative mt-4 flex items-center justify-between gap-2 text-[12px] text-index">
          <span>Tu reseña · la vemos y la publicamos</span>
          <button onClick={() => quitarResena(r.id)} className="font-semibold hover:text-ink">
            Quitar
          </button>
        </p>
      )}
    </figure>
  )
}

/** Cuántas columnas entran (1 en el celular, que usa el carrusel). */
function useColumnas() {
  const leer = () => (typeof window === 'undefined' ? 3 : window.matchMedia('(min-width: 1024px)').matches ? 3 : window.matchMedia('(min-width: 640px)').matches ? 2 : 1)
  const [n, setN] = useState(leer)
  useEffect(() => {
    const al = () => setN(leer())
    window.addEventListener('resize', al)
    return () => window.removeEventListener('resize', al)
  }, [])
  return n
}

/** Resumen de arriba: promedio, estrellas, cantidad y el botón para dejar una reseña. */
function Resumen({ lista, onDejar }: { lista: Resena[]; onDejar: () => void }) {
  const puntajes = lista.map((r) => r.rating).filter((n): n is number => !!n)
  const promedio = puntajes.length ? puntajes.reduce((a, b) => a + b, 0) / puntajes.length : 0
  const cinco = puntajes.filter((n) => n === 5).length
  return (
    <div className="surface relative flex flex-wrap items-center gap-x-6 gap-y-4 overflow-hidden px-6 py-5 sm:flex-nowrap">
      <span aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 size-48 rounded-full bg-accent/15 blur-3xl" />
      {puntajes.length > 0 && (
        <div className="relative flex items-center gap-4">
          <span className="font-display text-[2.6rem] font-extrabold leading-none tracking-tight">{promedio.toFixed(1).replace('.', ',')}</span>
          <span>
            <Stars value={promedio} size={17} />
            <span className="mt-1 block text-[12.5px] leading-snug text-index">
              {lista.length} {lista.length === 1 ? 'reseña' : 'reseñas'}
              {cinco > 0 && ` · ${Math.round((cinco / puntajes.length) * 100)}% de 5 estrellas`}
            </span>
          </span>
        </div>
      )}
      <Button size="md" onClick={onDejar} className="relative w-full sm:w-auto">
        <Icon name="star" size={16} filled /> Dejar mi reseña
      </Button>
    </div>
  )
}

/** Reseñas de clientes + botón para dejar una nueva. */
export function Testimonials() {
  const [open, setOpen] = useState(false)
  const [visibles, setVisibles] = useState(PASO)
  const [actual, setActual] = useState(0)
  const carril = useRef<HTMLUListElement>(null)
  const todas = useResenasLocales()
  const { productos } = useProductos()
  const columnas = useColumnas()

  const publicadas = useMemo(() => todas.filter((r) => !r.pendiente), [todas])
  const conModelo = useMemo(() => new Map(todas.map((r) => [r.id, buscarModelo(r.model, productos)])), [todas, productos])

  const alDeslizar = () => {
    const el = carril.current
    if (!el || !el.firstElementChild) return
    const ancho = (el.firstElementChild as HTMLElement).offsetWidth + 12
    setActual(Math.round(el.scrollLeft / ancho))
  }
  const irA = (i: number) => {
    const el = carril.current
    const item = el?.children[i] as HTMLElement | undefined
    if (el && item) el.scrollTo({ left: item.offsetLeft - el.offsetLeft - 16, behavior: 'smooth' })
  }

  return (
    <section className="page-x relative pb-4 pt-14 sm:pt-20" aria-labelledby="clientes">
      <div className="mb-7 grid items-end gap-5 sm:mb-10 lg:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <p className="label mb-2 text-accent sm:mb-3">Reseñas</p>
          <h2 id="clientes" className="display-section !text-[clamp(1.3rem,3.2vw,2.1rem)]">
            Lo que dicen nuestros clientes
          </h2>
          <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-index">Opiniones de quienes ya compraron en Boom Zapas: el par, el envío y la atención.</p>
        </div>
        <Resumen lista={publicadas} onDejar={() => setOpen(true)} />
      </div>

      {todas.length === 0 ? (
        <Reveal>
          <div className="surface flex flex-col items-center px-6 py-12 text-center">
            <Stars value={0} size={22} />
            <p className="mt-4 text-[16px] font-semibold">Todavía no hay reseñas publicadas</p>
            <p className="mt-1.5 text-[14px] text-index">¿Compraste con nosotros? Contanos cómo te fue y sé el primero.</p>
          </div>
        </Reveal>
      ) : (
        <>
          {/* celular: carrusel que se desliza con el dedo */}
          <ul
            ref={carril}
            onScroll={alDeslizar}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden"
          >
            {todas.map((r) => (
              <li key={r.id} className="w-[86%] shrink-0 snap-start">
                <Tarjeta r={r} producto={conModelo.get(r.id)} />
              </li>
            ))}
          </ul>

          {/* compu: columnas parejas, en orden de lectura (izquierda a derecha) */}
          {columnas > 1 && (
            <div className="hidden items-start gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: columnas }, (_, c) => (
                <ul key={c} className="grid min-w-0 grid-cols-1 gap-4">
                  {todas.slice(0, visibles).map((r, i) =>
                    i % columnas === c ? (
                      <li key={r.id}>
                        <Reveal delay={c * 0.07}>
                          <Tarjeta r={r} producto={conModelo.get(r.id)} />
                        </Reveal>
                      </li>
                    ) : null,
                  )}
                </ul>
              ))}
            </div>
          )}

          {/* puntitos del carrusel (celular) */}
          {todas.length > 1 && (
            <div className="mt-4 flex justify-center gap-1.5 sm:hidden" aria-hidden="true">
              {todas.slice(0, 10).map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => irA(i)}
                  className={cn('h-1.5 rounded-full transition-all duration-300', i === actual ? 'w-6 bg-accent' : 'w-1.5 bg-control')}
                />
              ))}
            </div>
          )}

          {visibles < todas.length && (
            <div className="mt-6 hidden text-center sm:block">
              <Button variant="outline" onClick={() => setVisibles((v) => v + PASO)}>
                Ver más reseñas ({todas.length - visibles})
              </Button>
            </div>
          )}
        </>
      )}

      <ReviewDialog open={open} onClose={() => setOpen(false)} />
    </section>
  )
}
