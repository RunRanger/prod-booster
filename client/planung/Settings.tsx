import { type FormEvent, useState } from 'react'
import { aiUsage, saveSettings, type Settings as Values, settings } from '../common/api.ts'
import { attempt, useLive } from '../common/live.ts'
import { supabase } from '../common/supabase.ts'

export function Settings() {
  const { data, refresh } = useLive(settings())
  return (
    <div className="lists stack">
      <h2>Einstellungen</h2>
      {data && <Rules initial={data} onSaved={refresh} />}
      <Usage />
      <button className="button back" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Abmelden</button>
    </div>
  )
}

const number = new Intl.NumberFormat('de-DE')

function Usage() {
  const { data } = useLive(aiUsage())
  if (!data) return null
  return (
    <p className="muted">
      KI heute: {data.requestsToday} von {data.dailyLimit} Anfragen. In diesem Monat: {number.format(data.monthRequests)}{' '}
      Anfragen, {number.format(data.monthInput)} Tokens gesendet und {number.format(data.monthOutput)} erhalten.{' '}
      <a href="https://aistudio.google.com/billing" target="_blank" rel="noreferrer">Kosten bei Google ansehen</a>
    </p>
  )
}

function Rules({ initial, onSaved }: { initial: Values; onSaved: () => void }) {
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  function change(changes: Partial<Values>) {
    setValues({ ...values, ...changes })
    setSaved(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const ok = await attempt(() => saveSettings({ ...values, foodRules: values.foodRules.trim() }))
    setBusy(false)
    setSaved(ok)
    if (ok) onSaved()
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <label className="field">
        Grundregeln für Gerichte
        <textarea
          value={values.foodRules}
          rows={6}
          maxLength={1000}
          placeholder={'Eine Regel pro Zeile, z. B.\nImmer proteinreich\nKeine Nüsse'}
          onChange={(event) => change({ foodRules: event.target.value })}
        />
      </label>
      <p className="muted">Diese Regeln gelten bei jedem Vorschlag und gehen dafür an den KI-Anbieter.</p>
      <label className="field">
        Portionen
        <input
          type="number"
          min={1}
          max={20}
          required
          value={values.servings || ''}
          onChange={(event) => change({ servings: Number(event.target.value) })}
        />
      </label>
      <div className="row">
        <button className="button primary" disabled={busy}>Speichern</button>
        {saved && <span role="status">Gespeichert.</span>}
      </div>
    </form>
  )
}
