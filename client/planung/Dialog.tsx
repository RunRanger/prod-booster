import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Icon } from '../common/ui.tsx'

/** Formular in einem Dialog. `onSave` und `onDelete` geben an, ob der Dialog schließen darf. */
export function FormDialog({ title, children, onSave, onDelete, onClose }: {
  title: string
  children: ReactNode
  onSave: (form: FormData) => Promise<boolean>
  onDelete?: () => Promise<boolean>
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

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
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <form className="stack" onSubmit={submit}>
        <div className="row">
          <h2>{title}</h2>
          <span className="spacer" />
          <button type="button" className="button quiet square" aria-label="Schließen" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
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
    </dialog>
  )
}
