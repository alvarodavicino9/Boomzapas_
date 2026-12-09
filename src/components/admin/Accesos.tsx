import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { nube } from '@/lib/nube'
import { cn, formatDate } from '@/lib/format'
import { mailValido, normalizarMail } from '@/hooks/useAdminToken'
import { Avatar, Card, Etiqueta } from './ui'

interface Acceso {
  email: string
  tiene_cuenta: boolean
  confirmado: boolean
  ultimo_ingreso: string | null
}

const traducir = (m: string) =>
  /sin permiso/i.test(m)
    ? 'Tu cuenta no tiene permiso para cambiar los accesos.'
    : /vos mismo/i.test(m)
      ? 'No podés sacarte el acceso a vos mismo.'
      : /al menos un/i.test(m)
        ? 'Tiene que quedar al menos una persona con acceso.'
        : /inválido/i.test(m)
          ? 'Ese mail no es válido.'
          : 'No se pudo guardar. Probá de nuevo.'

/** Quién puede entrar al panel: la lista de mails con acceso y si ya crearon su usuario. */
export function Accesos({ miMail }: { miMail: string }) {
  const [lista, setLista] = useState<Acceso[] | null>(null)
  const [falta, setFalta] = useState(false)
  const [nuevo, setNuevo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const sb = await nube()
      const { data, error: e } = await sb.rpc('accesos_panel')
      if (e) {
        // la función todavía no se creó en Supabase
        if (/accesos_panel|schema cache|does not exist/i.test(e.message)) setFalta(true)
        else setError(traducir(e.message))
        return
      }
      setFalta(false)
      setLista((data as Acceso[]) ?? [])
    } catch {
      setError('No pudimos cargar los accesos.')
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const agregar = async (e: React.FormEvent) => {
    e.preventDefault()
    const mail = normalizarMail(nuevo)
    setOk(null)
    if (!mailValido(mail)) return setError('Escribí un mail válido, por ejemplo nombre@gmail.com.')
    if (lista?.some((a) => a.email === mail)) return setError('Ese mail ya tiene acceso.')
    setOcupado(true)
    setError(null)
    const sb = await nube()
    const { error: err } = await sb.rpc('agregar_acceso', { mail })
    setOcupado(false)
    if (err) return setError(traducir(err.message))
    setNuevo('')
    setOk(`Listo: ${mail} ya puede entrar. Si todavía no tiene usuario, creálo en Supabase → Authentication → Users → Add user, con ese mismo mail.`)
    cargar()
  }

  const quitar = async (mail: string) => {
    setOk(null)
    setError(null)
    setOcupado(true)
    const sb = await nube()
    const { error: err } = await sb.rpc('quitar_acceso', { mail })
    setOcupado(false)
    if (err) return setError(traducir(err.message))
    setOk(`Le sacaste el acceso a ${mail}.`)
    cargar()
  }

  return (
    <Card title="Accesos al panel" hint="Quién puede entrar. El mail tiene que ser exactamente el mismo con el que se creó el usuario.">
      {falta ? (
        <p className="rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-index">
          Para ver y cambiar los accesos desde acá falta correr <b className="text-ink">supabase/panel-accesos.sql</b> en el SQL Editor de Supabase.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {lista === null && <li className="px-4 py-3 text-[13px] text-index">Cargando…</li>}
            {lista?.map((a) => {
              const yo = a.email === normalizarMail(miMail)
              return (
                <li key={a.email} className="flex items-center gap-3 px-4 py-3">
                  <Avatar nombre={a.email} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">
                      {a.email} {yo && <span className="text-index">(vos)</span>}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-index">
                      {!a.tiene_cuenta ? (
                        <Etiqueta color="#f0a93b">Falta crear el usuario</Etiqueta>
                      ) : !a.confirmado ? (
                        <Etiqueta color="#f0a93b">Mail sin confirmar</Etiqueta>
                      ) : (
                        <Etiqueta color="#3fbf7f">Puede entrar</Etiqueta>
                      )}
                      {a.ultimo_ingreso && <span>Último ingreso {formatDate(a.ultimo_ingreso)}</span>}
                    </div>
                  </div>
                  {!yo && (
                    <button
                      type="button"
                      onClick={() => quitar(a.email)}
                      disabled={ocupado}
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-index hover:bg-white/[0.06] hover:text-[#ff8f94]"
                      aria-label={`Sacarle el acceso a ${a.email}`}
                      title="Sacar acceso"
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>

          <form onSubmit={agregar} className="mt-4 flex gap-2" noValidate>
            <input
              className={cn('field-line min-w-0 flex-1 normal-case', error && 'border-[#ff5a63]/70')}
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="mail@ejemplo.com"
              value={nuevo}
              onChange={(e) => {
                setNuevo(e.target.value)
                setError(null)
              }}
              aria-label="Mail para dar acceso"
            />
            <Button type="submit" disabled={ocupado || !nuevo.trim()}>
              <Icon name="plus" size={15} className="mr-1.5" /> Dar acceso
            </Button>
          </form>
          {error && <p className="mt-2 text-[12.5px] text-[#ff8f94]">{error}</p>}
          {ok && <p className="mt-2 text-[12.5px] leading-snug text-[#9fe3c0]">{ok}</p>}
        </>
      )}
    </Card>
  )
}
