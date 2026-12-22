import { type FormEvent, type ReactNode, useState } from 'react'
import {
  byName, formatAmount, mergeIngredients, parseIngredient, parseQuantity, readable,
} from '../../shared/ingredients.ts'
import type { Ingredient, StockItem } from '../../shared/types.ts'
import { addStock, deleteStockItem, replaceStockItem, type ScanKind, scanStock, stock } from './api.ts'
import { prepareFiles } from './files.ts'
import { attempt, useLive } from './live.ts'
import './stock.css'
import { Check, Icon } from './ui.tsx'

const QUANTITY_ERROR = 'Schreibe die Menge wie „250 g“ oder „2 Dosen“, oder lass sie leer.'

/** Bestand ansehen, von Hand pflegen und aus Bildern füllen. `aside` steht neben der Überschrift. */
export function StockPanel({ aside }: { aside?: ReactNode }) {
  const { data, mutate, refresh } = useLive(stock())
  const [editing, setEditing] = useState<number | null>(null)
  const [scanned, setScanned] = useState<{ kind: ScanKind; items: Ingredient[] } | null>(null)
  if (!data) return null

  if (scanned) {
    return (
      <Review
        kind={scanned.kind}
        items={scanned.items}
        onClose={() => {
          setScanned(null)
          void refresh()
        }}
      />
    )
  }

  const items = data.toSorted((a, b) => Number(b.needsCheck) - Number(a.needsCheck) || byName(a, b))
  return (
    <div className="stock-panel stack">
      <div className="row">
        <h1>Bestand</h1>
        <span className="spacer" />
        {aside}
      </div>
      <Scan knownNames={data.map((item) => item.name)} onScanned={(kind, found) => setScanned({ kind, items: found })} />
      <AddItem onAdded={refresh} />
      {items.length === 0 && (
        <p className="empty">Noch nichts erfasst. Lies einen Kassenbon ein, mach ein Foto oder trage Artikel ein.</p>
      )}
      <ul className="stock-list">
        {items.map((item) => (
          <li key={item.id}>
            {editing === item.id ? (
              <EditItem
                item={item}
                onCancel={() => setEditing(null)}
                onSave={(next) => {
                  setEditing(null)
                  void mutate(
                    (all) => all.map((i) => (i.id === item.id ? { ...i, ...next, needsCheck: false } : i)),
                    () => replaceStockItem(item.id, next),
                  )
                }}
                onDelete={() => {
                  setEditing(null)
                  void mutate((all) => all.filter((i) => i.id !== item.id), () => deleteStockItem(item.id))
                }}
              />
            ) : (
              <button className="stock-item" onClick={() => setEditing(item.id)}>
                <span>
                  {item.name}
                  {item.needsCheck && <small>{item.amount === 0 ? 'Vermutlich leer' : 'Bitte nachsehen'}</small>}
                </span>
                <span className="muted">{formatAmount(readable(item)) || 'vorhanden'}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Scan({ knownNames, onScanned }: {
  knownNames: string[]
  onScanned: (kind: ScanKind, items: Ingredient[]) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function scan(kind: ScanKind, files: File[]) {
    if (!files.length) return
    setBusy(true)
    setError(null)
    try {
      const items = await scanStock({ kind, knownNames, files: await prepareFiles(files) })
      if (items.length) onScanned(kind, mergeIngredients(items))
      else setError('Darauf waren keine Lebensmittel zu erkennen.')
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const picker = (kind: ScanKind, accept: string, label: string) => (
    <label className="button" aria-disabled={busy}>
      <input
        type="file"
        className="file-input"
        accept={accept}
        multiple
        disabled={busy}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          // Dieselbe Datei soll sich danach noch einmal wählen lassen.
          event.target.value = ''
          void scan(kind, files)
        }}
      />
      <Icon name="plus" /> {label}
    </label>
  )

  return (
    <div className="stack scan">
      <div className="scan-buttons">
        {picker('receipt', 'image/*,application/pdf', 'Kassenbon')}
        {picker('shelf', 'image/*', 'Foto vom Vorrat')}
      </div>
      {busy ? (
        <p role="status">Die Bilder werden gelesen …</p>
      ) : (
        <p className="muted">Bilder gehen zum Auslesen an den KI-Anbieter. Gespeichert werden sie in der App nicht.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}

function AddItem({ onAdded }: { onAdded: () => void }) {
  const [line, setLine] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const item = parseIngredient(line)
    if (!item || busy) return
    setBusy(true)
    if (await attempt(() => addStock([item]))) {
      setLine('')
      onAdded()
    }
    setBusy(false)
  }

  return (
    <form className="stock-add" onSubmit={submit}>
      <input
        value={line}
        maxLength={200}
        placeholder="z. B. 500 g Haferflocken"
        aria-label="Artikel zum Bestand hinzufügen"
        onChange={(event) => setLine(event.target.value)}
      />
      <button className="button primary" disabled={!line.trim() || busy}>Hinzufügen</button>
    </form>
  )
}

function EditItem({ item, onSave, onDelete, onCancel }: {
  item: StockItem
  onSave: (item: Ingredient) => void
  onDelete: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(formatAmount(readable(item)))
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseQuantity(quantity)
    if (parsed) onSave({ name: name.trim(), ...parsed })
    else setInvalid(true)
  }

  return (
    <form className="stack stock-edit" onSubmit={submit}>
      <div className="stock-fields">
        <label className="field">
          Artikel
          <input value={name} maxLength={200} pattern=".*\S.*" required onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Menge
          <input
            value={quantity}
            maxLength={40}
            placeholder="unbekannt"
            onChange={(event) => {
              setQuantity(event.target.value)
              setInvalid(false)
            }}
          />
        </label>
      </div>
      {invalid && <p className="error" role="alert">{QUANTITY_ERROR}</p>}
      <div className="row">
        <button type="button" className="button danger" onClick={onDelete}>Entfernen</button>
        <span className="spacer" />
        <button type="button" className="button quiet" onClick={onCancel}>Abbrechen</button>
        <button className="button primary">Speichern</button>
      </div>
    </form>
  )
}

interface Row {
  name: string
  quantity: string
  chosen: boolean
}

/** Erkannte Artikel prüfen, ändern und abwählen, bevor sie in den Bestand kommen. */
function Review({ kind, items, onClose }: { kind: ScanKind; items: Ingredient[]; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() =>
    items.map((item) => ({ name: item.name, quantity: formatAmount(item), chosen: true })),
  )
  // Ein Kassenbon bringt etwas dazu, ein Foto zeigt, was da ist.
  const [replace, setReplace] = useState(kind === 'shelf')
  const [invalid, setInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const chosen = rows.filter((row) => row.chosen && row.name.trim())

  const change = (index: number, changes: Partial<Row>) => {
    setInvalid(false)
    setRows(rows.map((row, i) => (i === index ? { ...row, ...changes } : row)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const result = chosen.flatMap((row) => {
      const quantity = parseQuantity(row.quantity)
      return quantity ? [{ name: row.name.trim(), ...quantity }] : []
    })
    if (result.length < chosen.length) return setInvalid(true)
    setBusy(true)
    if (await attempt(() => addStock(result, replace))) onClose()
    else setBusy(false)
  }

  return (
    <form className="stock-panel stack" onSubmit={submit}>
      <h1>{kind === 'receipt' ? 'Auf dem Kassenbon' : 'Auf dem Foto'}</h1>
      <p className="muted">Wähle ab, was nicht in den Bestand soll. Namen und Mengen kannst du ändern.</p>
      <ul className="stock-list">
        {rows.map((row, i) => (
          <li key={i} className={row.chosen ? 'scan-row' : 'scan-row is-off'}>
            <Check kind="choice" checked={row.chosen} onChange={(value) => change(i, { chosen: value })}>
              <span className="sr-only">{row.name || 'Artikel'} übernehmen</span>
            </Check>
            <input
              aria-label="Artikel"
              value={row.name}
              maxLength={200}
              disabled={!row.chosen}
              onChange={(event) => change(i, { name: event.target.value })}
            />
            <input
              aria-label={`Menge für ${row.name}`}
              value={row.quantity}
              maxLength={40}
              placeholder="unbekannt"
              aria-invalid={row.chosen && !parseQuantity(row.quantity)}
              disabled={!row.chosen}
              onChange={(event) => change(i, { quantity: event.target.value })}
            />
          </li>
        ))}
      </ul>
      <Check kind="choice" checked={replace} onChange={setReplace}>
        Bisherige Mengen dieser Artikel ersetzen statt dazuzählen
      </Check>
      {invalid && <p className="error" role="alert">{QUANTITY_ERROR}</p>}
      <div className="row">
        <button type="button" className="button quiet" disabled={busy} onClick={onClose}>Verwerfen</button>
        <span className="spacer" />
        <button className="button primary" disabled={busy || !chosen.length}>
          {chosen.length === 1 ? '1 Artikel übernehmen' : `${chosen.length} Artikel übernehmen`}
        </button>
      </div>
    </form>
  )
}
