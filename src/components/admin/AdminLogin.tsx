import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Logo } from '@/components/ui/Logo'
import { cn } from '@/lib/format'
import { mailRecordado, mailValido, normalizarMail } from '@/hooks/useAdminToken'

type Modo = 'entrar' | 'recuperar' | 'enviado'

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

function Marco({ titulo, bajada, children }: { titulo: string; bajada: ReactNode; children: ReactNode }) {
  return (
    <div
      className="relative grid min-h-dvh place-items-center overflow-hidden bg-gallery px-5 py-10"
      style={{ backgroundImage: 'radial-gradient(70% 55% at 50% 0%, rgb(var(--bz-glow, 150 12 20) / 0.35), transparent 70%)' }}
    >
      <div className="surface relative w-full max-w-sm border border-line p-7 sm:p-8">
        <div className="text-center">
          <Logo size={64} className="mx-auto" />
          <h1 className="font-display mt-5 text-[1.5rem] font-bold leading-tight">{titulo}</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-index">{bajada}</p>
        </div>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  )
}

function Aviso({ tipo, children }: { tipo: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const estilos = {
    error: 'border-[#ff5a63]/35 bg-[#ff5a63]/10 text-[#ffb3b7]',
    ok: 'border-[#3fbf7f]/35 bg-[#3fbf7f]/10 text-[#9fe3c0]',
    info: 'border-line bg-white/[0.04] text-index',
  }[tipo]
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={cn('flex gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] leading-snug', estilos)}>
      <Icon name={tipo === 'ok' ? 'check' : tipo === 'error' ? 'alert' : 'mail'} size={16} className="mt-px shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function CampoMail({ valor, onChange, error, autoFocus }: { valor: string; onChange: (v: string) => void; error?: string; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="label block text-index">Mail</span>
      <input
        className={cn('field-line mt-2 normal-case', error && 'border-[#ff5a63]/70')}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="nombre@gmail.com"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        autoFocus={autoFocus}
      />
      {error && <span className="mt-1.5 block text-[12px] text-[#ff8f94]">{error}</span>}
    </label>
  )
}

export function CampoClave({
  etiqueta = 'Contraseña',
  valor,
  onChange,
  autoComplete,
  error,
  autoFocus,
  ayuda,
}: {
  etiqueta?: string
  valor: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  error?: string
  autoFocus?: boolean
  ayuda?: ReactNode
}) {
  const [ver, setVer] = useState(false)
  const [mayus, setMayus] = useState(false)
  const revisarMayus = (e: React.KeyboardEvent<HTMLInputElement>) => setMayus(e.getModifierState?.('CapsLock') ?? false)
  return (
    <label className="block">
      <span className="label block text-index">{etiqueta}</span>
      <span className="relative mt-2 block">
        <input
          className={cn('field-line pr-11 normal-case', error && 'border-[#ff5a63]/70')}
          type={ver ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={revisarMayus}
          onKeyDown={revisarMayus}
          onBlur={() => setMayus(false)}
          aria-invalid={!!error}
          autoFocus={autoFocus}
        />
        <button
          type="button"
          onClick={() => setVer((v) => !v)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-index hover:text-ink"
          aria-label={ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
          aria-pressed={ver}
        >
          <Icon name={ver ? 'eyeoff' : 'eye'} size={18} />
        </button>
      </span>
      {mayus && <span className="mt-1.5 block text-[12px] text-[#f0a93b]">Tenés las mayúsculas activadas.</span>}
      {error && <span className="mt-1.5 block text-[12px] text-[#ff8f94]">{error}</span>}
      {ayuda && !error && <span className="mt-1.5 block text-[12px] text-index">{ayuda}</span>}
    </label>
  )
}

export function AdminLogin({
  onEntrar,
  onRecuperar,
  avisoInicial,
}: {
  onEntrar: (mail: string, clave: string) => Promise<string | null>
  onRecuperar: (mail: string) => Promise<string | null>
  avisoInicial?: string | null
}) {
  const [modo, setModo] = useState<Modo>('entrar')
  const [mail, setMail] = useState(mailRecordado)
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(avisoInicial ?? null)
  const [errMail, setErrMail] = useState<string>()
  const [errClave, setErrClave] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [fallos, setFallos] = useState(0)

  const cambiarMail = (v: string) => {
    setMail(v)
    setErrMail(undefined)
    setError(null)
  }

  const validarMail = () => {
    if (!mail.trim()) return 'Escribí tu mail.'
    if (/\s/.test(mail.trim())) return 'El mail no puede tener espacios.'
    if (!mailValido(mail)) return 'Ese mail no parece válido (tiene que tener @ y el dominio, por ejemplo nombre@gmail.com).'
    return undefined
  }

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault()
    const em = validarMail()
    const ec = clave ? undefined : 'Escribí la contraseña.'
    setErrMail(em)
    setErrClave(ec)
    if (em || ec) return
    setLoading(true)
    setError(null)
    try {
      // cada intento fallido tarda un poco más (frena a quien quiera probar contraseñas)
      if (fallos) await espera(Math.min(6000, 500 * 2 ** fallos))
      const err = await onEntrar(normalizarMail(mail), clave)
      if (err) {
        setFallos((f) => f + 1)
        setError(err)
      }
    } catch {
      setError('No pudimos conectar. Revisá internet y probá de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const pedirLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const em = validarMail()
    setErrMail(em)
    if (em) return
    setLoading(true)
    setError(null)
    try {
      const err = await onRecuperar(normalizarMail(mail))
      if (err) setError(err)
      else setModo('enviado')
    } finally {
      setLoading(false)
    }
  }

  const volver = () => {
    setModo('entrar')
    setError(null)
    setErrMail(undefined)
  }

  if (modo === 'enviado')
    return (
      <Marco titulo="Revisá tu mail" bajada="Te mandamos un link para crear una contraseña nueva.">
        <div className="space-y-5">
          <Aviso tipo="ok">
            Si <b className="font-semibold text-white">{normalizarMail(mail)}</b> tiene cuenta en el panel, en unos minutos te llega el mail. Abrilo en este
            mismo dispositivo y tocá el link.
          </Aviso>
          <p className="text-[12.5px] leading-relaxed text-index">¿No llega? Revisá la carpeta de spam o promociones. El link sirve una sola vez y vence en una hora.</p>
          <Button type="button" size="lg" full variant="outline" onClick={volver}>
            Volver a entrar
          </Button>
        </div>
      </Marco>
    )

  if (modo === 'recuperar')
    return (
      <Marco titulo="¿Olvidaste tu contraseña?" bajada="Escribí tu mail y te mandamos un link para crear una nueva.">
        <form onSubmit={pedirLink} className="space-y-5" noValidate>
          <CampoMail valor={mail} onChange={cambiarMail} error={errMail} autoFocus />
          {error && <Aviso tipo="error">{error}</Aviso>}
          <Button type="submit" size="lg" full disabled={loading}>
            {loading ? 'Mandando…' : 'Mandarme el link'}
          </Button>
          <button type="button" onClick={volver} className="label block w-full text-center text-index hover:text-ink">
            Volver
          </button>
        </form>
      </Marco>
    )

  return (
    <Marco titulo="Panel Boom Zapas" bajada="Pedidos, stock, caja, clientes y reseñas en un solo lugar.">
      <form onSubmit={entrar} className="space-y-5" noValidate>
        <CampoMail valor={mail} onChange={cambiarMail} error={errMail} autoFocus={!mail} />
        <CampoClave
          valor={clave}
          onChange={(v) => {
            setClave(v)
            setErrClave(undefined)
            setError(null)
          }}
          autoComplete="current-password"
          error={errClave}
          autoFocus={!!mail}
        />
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Button type="submit" size="lg" full disabled={loading}>
          {loading ? 'Entrando…' : 'Entrar'}
        </Button>
        <div className="flex items-center justify-between gap-3 text-[12.5px]">
          <button
            type="button"
            onClick={() => {
              setModo('recuperar')
              setError(null)
            }}
            className="font-medium text-accent-soft hover:text-ink"
          >
            ¿Olvidaste tu contraseña?
          </button>
          <Link to="/" className="text-index hover:text-ink">
            Volver a la tienda
          </Link>
        </div>
      </form>
    </Marco>
  )
}

/** Después de tocar el link del mail: elegir la contraseña nueva. */
export function NuevaClave({ email, onGuardar, onCancelar }: { email: string; onGuardar: (clave: string) => Promise<string | null>; onCancelar: () => void }) {
  const [clave, setClave] = useState('')
  const [otra, setOtra] = useState('')
  const [errClave, setErrClave] = useState<string>()
  const [errOtra, setErrOtra] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const reglas = [
    { ok: clave.length >= 8, t: '8 caracteres o más' },
    { ok: /[a-zA-Z]/.test(clave) && /\d/.test(clave), t: 'letras y números' },
  ]

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const ec = !clave ? 'Escribí la contraseña nueva.' : reglas.every((r) => r.ok) ? undefined : 'Tiene que tener 8 caracteres o más, con letras y números.'
    const eo = !ec && clave !== otra ? 'Las dos contraseñas no son iguales.' : undefined
    setErrClave(ec)
    setErrOtra(eo)
    if (ec || eo) return
    setLoading(true)
    setError(null)
    try {
      const err = await onGuardar(clave)
      if (err) setError(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Marco titulo="Elegí tu contraseña nueva" bajada={email ? <>Para la cuenta {email}.</> : 'Para entrar al panel.'}>
      <form onSubmit={guardar} className="space-y-5" noValidate>
        <CampoClave
          etiqueta="Contraseña nueva"
          valor={clave}
          onChange={(v) => {
            setClave(v)
            setErrClave(undefined)
          }}
          autoComplete="new-password"
          error={errClave}
          autoFocus
          ayuda={
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {reglas.map((r) => (
                <span key={r.t} className={cn('inline-flex items-center gap-1', r.ok && 'text-[#3fbf7f]')}>
                  <Icon name={r.ok ? 'check' : 'minus'} size={13} /> {r.t}
                </span>
              ))}
            </span>
          }
        />
        <CampoClave
          etiqueta="Repetila"
          valor={otra}
          onChange={(v) => {
            setOtra(v)
            setErrOtra(undefined)
          }}
          autoComplete="new-password"
          error={errOtra}
        />
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Button type="submit" size="lg" full disabled={loading}>
          {loading ? 'Guardando…' : 'Guardar y entrar'}
        </Button>
        <button type="button" onClick={onCancelar} className="label block w-full text-center text-index hover:text-ink">
          Cancelar
        </button>
      </form>
    </Marco>
  )
}
