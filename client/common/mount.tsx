import { type FormEvent, type ReactNode, StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './common.css'
import { useStatus } from './live.ts'
import { isConfigured, supabase } from './supabase.ts'
import { ThemeButton } from './theme.tsx'

function Login() {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    setBusy(false)
    if (error) {
      setError(
        error.code === 'invalid_credentials'
          ? 'E-Mail oder Passwort stimmt nicht.'
          : 'Anmelden hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.',
      )
    }
  }

  return (
    <form className="login stack" onSubmit={submit}>
      <h1>Anmelden</h1>
      <p className="muted">Nutze auf allen Geräten dasselbe Konto, dann sehen alle dieselben Daten.</p>
      <label className="field">
        E-Mail
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        Passwort
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>Anmelden</button>
      <ThemeButton />
    </form>
  )
}

function StatusBar() {
  const { offline, message } = useStatus()
  const text = message ?? (offline ? 'Keine Verbindung. Du siehst den letzten Stand.' : null)
  // Als Popover liegt der Hinweis auch über geöffneten Dialogen.
  return text && (
    <p key={text} ref={(element) => element?.showPopover()} popover="manual" className="status" role="status">
      {text}
    </p>
  )
}

function Gate({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  if (userId === undefined) return null
  if (userId === null) return <Login />
  return (
    <>
      {children}
      <StatusBar />
    </>
  )
}

export function mount(app: ReactNode) {
  createRoot(document.getElementById('app')!).render(
    <StrictMode>
      {isConfigured ? (
        <Gate>{app}</Gate>
      ) : (
        <p className="login">
          Supabase ist noch nicht eingerichtet. Trage <code>VITE_SUPABASE_URL</code> und{' '}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> ein, wie in der README beschrieben.
        </p>
      )}
    </StrictMode>,
  )
}
