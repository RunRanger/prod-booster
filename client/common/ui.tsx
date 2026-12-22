import type { ReactNode } from 'react'
import { addDays } from '../../shared/dates.ts'

/** `kind="choice"` für Auswahlfelder, bei denen ein Haken nicht „erledigt“ bedeutet. */
export function Check({ checked, kind = 'done', onChange, children }: {
  checked: boolean
  kind?: 'done' | 'choice'
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label className={checked && kind === 'done' ? 'check is-done' : 'check'}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check-text">{children}</span>
    </label>
  )
}

const ICONS = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  gear: 'M4 8h8M18 8h2M4 16h2M12 16h8M12 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M6 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  book: 'M12 7c-2-1.7-5-2-8-1.5v12.5c3-.5 6-.2 8 1.5 2-1.7 5-2 8-1.5V5.5c-3-.5-6-.2-8 1.5v12.5',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
}

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Tag wechseln: zurück, Datum wählen, vor. */
export function DayPicker({ date, today, onChange }: {
  date: string
  today: string
  onChange: (date: string) => void
}) {
  return (
    <div className="day-picker">
      {date !== today && (
        <button className="button" onClick={() => onChange(today)}>Heute</button>
      )}
      <button className="button square" aria-label="Vorheriger Tag" onClick={() => onChange(addDays(date, -1))}>
        <Icon name="left" />
      </button>
      <input
        type="date"
        aria-label="Tag wählen"
        value={date}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
      <button className="button square" aria-label="Nächster Tag" onClick={() => onChange(addDays(date, 1))}>
        <Icon name="right" />
      </button>
    </div>
  )
}
