import { useCallback, useEffect, useState } from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { haySesionGuardada, nube } from '@/lib/nube'
import { vaciarPanel } from '@/lib/adminStore'

/**
 * - cargando: revisando si hay una sesión guardada
 * - fuera: hay que entrar con mail y contraseña
 * - nueva-clave: entró desde el link del mail de "olvidé mi contraseña" y tiene que elegir una nueva
 * - dentro: en el panel
 */
export type EstadoSesion = 'cargando' | 'fuera' | 'nueva-clave' | 'dentro'

const MAIL_GUARDADO = 'bz_panel_mail'

export const normalizarMail = (m: string) => m.trim().toLowerCase()
export const mailValido = (m: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizarMail(m))

/** El último mail con el que se entró en este navegador (para no tener que escribirlo de nuevo). */
export function mailRecordado(): string {
  try {
    return localStorage.getItem(MAIL_GUARDADO) ?? ''
  } catch {
    return ''
  }
}
const recordarMail = (m: string) => {
  try {
    localStorage.setItem(MAIL_GUARDADO, m)
  } catch {
    /* sin almacenamiento */
  }
}

/** ¿El link del mail ("olvidé mi contraseña") trajo la sesión en la dirección? */
const vieneDeLink = () => /(^|[#&])(access_token|error_code|error)=/.test(window.location.hash)

/** Lee el error que pueda traer el link del mail en la dirección (por ejemplo, si ya venció). */
function errorDelLink(): string | null {
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const codigo = h.get('error_code') ?? h.get('error')
  if (!codigo) return null
  if (/expired|otp/i.test(codigo)) return 'El link del mail ya venció o ya se usó. Pedí uno nuevo con "¿Olvidaste tu contraseña?".'
  return 'No pudimos usar ese link. Pedí uno nuevo con "¿Olvidaste tu contraseña?".'
}

const limpiarDireccion = () => window.history.replaceState(null, '', window.location.pathname + window.location.search)

/** Traduce los errores de Supabase a algo que se entienda. */
function mensajeDe(error: AuthError | Error | null | undefined, contexto: 'entrar' | 'recuperar' | 'clave'): string {
  const e = error as (AuthError & { code?: string }) | null
  const codigo = e?.code ?? ''
  const texto = e?.message ?? ''
  const status = (e as AuthError | null)?.status ?? 0
  if (!e) return 'Algo salió mal. Probá de nuevo.'
  if (status === 429 || /rate.?limit|too many/i.test(codigo + texto))
    return contexto === 'recuperar'
      ? 'Ya mandamos varios mails seguidos. Esperá unos minutos y revisá la casilla (y la carpeta de spam).'
      : 'Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.'
  if (/fetch|network|failed to/i.test(texto) || status === 0) return 'No pudimos conectar. Revisá internet y probá de nuevo.'
  if (codigo === 'email_not_confirmed' || /not confirmed/i.test(texto))
    return 'Ese mail todavía no está confirmado. Revisá la casilla o pedí que lo confirmen en Supabase.'
  if (codigo === 'invalid_credentials' || /invalid login/i.test(texto))
    return 'El mail o la contraseña no coinciden. Fijate que el mail esté bien escrito (con números y todo) o usá "¿Olvidaste tu contraseña?".'
  if (codigo === 'same_password') return 'Esa es la contraseña que ya tenías. Elegí una distinta.'
  if (codigo === 'weak_password' || /password should/i.test(texto)) return 'La contraseña es muy débil. Usá al menos 8 caracteres, mezclando letras y números.'
  if (codigo === 'user_banned') return 'Esa cuenta está bloqueada.'
  return contexto === 'clave' ? 'No pudimos guardar la contraseña. Pedí un link nuevo y probá de nuevo.' : 'Algo salió mal. Probá de nuevo.'
}

/** ¿Este mail está en la lista de administradores de Supabase? */
async function esAdmin(): Promise<boolean> {
  const sb = await nube()
  const { data, error } = await sb.rpc('es_admin')
  return !error && data === true
}

/**
 * Sesión del panel con Supabase (mail y contraseña).
 * `token` queda con el mail de quien entró (vacío si no hay sesión), para no cambiar el resto del panel.
 */
export function useAdminToken() {
  const [estado, setEstado] = useState<EstadoSesion>(() => (haySesionGuardada() || vieneDeLink() ? 'cargando' : 'fuera'))
  const [email, setEmail] = useState('')
  /** Aviso que trajo el link del mail (vencido, etc.), para mostrar en la pantalla de entrada. */
  const [avisoLink, setAvisoLink] = useState<string | null>(null)

  useEffect(() => {
    if (!haySesionGuardada() && !vieneDeLink()) return
    let vivo = true
    ;(async () => {
      const fallaLink = errorDelLink()
      if (fallaLink) {
        limpiarDireccion()
        if (vivo) {
          setAvisoLink(fallaLink)
          setEstado('fuera')
        }
        return
      }
      const recuperando = /type=recovery/.test(window.location.hash)
      const sb = await nube()
      // la librería lee la sesión del link (si vino de un mail) y la guarda
      const { data } = await sb.auth.getSession()
      if (vieneDeLink()) limpiarDireccion()
      if (!vivo) return
      if (data.session && recuperando) {
        setEmail(data.session.user.email ?? '')
        setEstado('nueva-clave')
        return
      }
      if (data.session && (await esAdmin())) {
        setEmail(data.session.user.email ?? '')
        setEstado('dentro')
      } else {
        if (data.session) await sb.auth.signOut()
        setEstado('fuera')
      }
    })().catch(() => vivo && setEstado('fuera'))
    return () => {
      vivo = false
    }
  }, [])

  /** Devuelve un mensaje de error, o null si entró. */
  const entrar = useCallback(async (mail: string, clave: string): Promise<string | null> => {
    const limpio = normalizarMail(mail)
    if (!mailValido(limpio)) return 'Ese mail no parece válido. Revisá que tenga @ y el dominio (por ejemplo, nombre@gmail.com).'
    if (!clave) return 'Escribí la contraseña.'
    let sb
    try {
      sb = await nube()
    } catch {
      return 'No pudimos conectar. Revisá internet y probá de nuevo.'
    }
    const { data, error } = await sb.auth.signInWithPassword({ email: limpio, password: clave })
    if (error || !data.session) return mensajeDe(error, 'entrar')
    if (!(await esAdmin())) {
      await sb.auth.signOut()
      return `La cuenta ${limpio} existe, pero no tiene permiso para el panel. Pedile a quien ya entra que la agregue en Herramientas → Accesos.`
    }
    recordarMail(limpio)
    setAvisoLink(null)
    setEmail(data.session.user.email ?? limpio)
    setEstado('dentro')
    return null
  }, [])

  /** Manda el mail para crear una contraseña nueva. Devuelve un error, o null si salió. */
  const recuperar = useCallback(async (mail: string): Promise<string | null> => {
    const limpio = normalizarMail(mail)
    if (!mailValido(limpio)) return 'Escribí bien tu mail para mandarte el link.'
    try {
      const sb = await nube()
      const { error } = await sb.auth.resetPasswordForEmail(limpio, { redirectTo: `${window.location.origin}/admin` })
      return error ? mensajeDe(error, 'recuperar') : null
    } catch {
      return 'No pudimos conectar. Revisá internet y probá de nuevo.'
    }
  }, [])

  /** Guarda la contraseña nueva (después del link del mail) y entra al panel. */
  const guardarClave = useCallback(async (clave: string): Promise<string | null> => {
    try {
      const sb = await nube()
      const { error } = await sb.auth.updateUser({ password: clave })
      if (error) return mensajeDe(error, 'clave')
      if (!(await esAdmin())) {
        await sb.auth.signOut()
        setEstado('fuera')
        return 'Listo, la contraseña quedó guardada, pero esta cuenta no tiene permiso para el panel.'
      }
      const { data } = await sb.auth.getUser()
      const mail = data.user?.email ?? email
      recordarMail(mail)
      setEmail(mail)
      setEstado('dentro')
      return null
    } catch {
      return 'No pudimos conectar. Revisá internet y probá de nuevo.'
    }
  }, [email])

  const logout = useCallback(async () => {
    try {
      const sb = await nube()
      await sb.auth.signOut()
    } catch {
      /* igual se cierra */
    }
    vaciarPanel()
    setEmail('')
    setEstado('fuera')
  }, [])

  return {
    estado,
    token: estado === 'dentro' ? email || 'admin' : '',
    email,
    avisoLink,
    entrar,
    recuperar,
    guardarClave,
    logout,
  }
}
