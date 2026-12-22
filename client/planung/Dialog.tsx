import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { attempt } from '../common/live.ts'
import { Icon } from '../common/ui.tsx'

export function Dialog({ title, wide = false, children, onClose }: {
  title: string
  /** Breites Fenster mit fester Höhe, dessen Inhalt selbst scrollt */
  wide?: boolean
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={wide ? 'stack wide' : 'stack'}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <span className="spacer" />
        <button type="button" className="button quiet square" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Formular in einem Dialog. `onSave` und `onDelete` geben an, ob der Dialog schließen darf. */
export function FormDialog({ title, wide, children, onSave, onDelete, onClose }: {
  title: string
  wide?: boolean
  children: ReactNode
  onSave: (form: FormData) => Promise<boolean>
  onDelete?: () => Promise<boolean>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)

  async function finish(action: () => Promise<boolean>) {
    setBusy(true)
    const ok = await action()
    setBusy(false)
    if (ok) onClose()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void finish(() => onSave(form))
  }

  return (
    <Dialog title={title} wide={wide} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {children}
        <div className="row">
          {onDelete && (
            <button type="button" className="button danger" disabled={busy} onClick={() => finish(onDelete)}>
              Löschen
            </button>
          )}
          <span className="spacer" />
          <button className="button primary" disabled={busy}>Speichern</button>
        </div>
      </form>
    </Dialog>
  )
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export interface DialogProps {
  onSaved: () => void
  onClose: () => void
}

/** Speichert und meldet, ob der Dialog schließen darf. */
export async function save(action: () => Promise<unknown>, onSaved: () => void) {
  const ok = await attempt(action)
  if (ok) onSaved()
  return ok
}
