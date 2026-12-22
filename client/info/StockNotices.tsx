import { type FormEvent, useState } from 'react'
import { byName, formatAmount, parseQuantity, readable } from '../../shared/ingredients.ts'
import type { StockItem } from '../../shared/types.ts'
import { deleteStockItem, replaceStockItem, stock } from '../common/api.ts'
import { useLive } from '../common/live.ts'

/** Fragt nach dem Kochen, was wirklich leer ist. */
export function StockNotices() {
  const { data, mutate } = useLive(stock())
  const items = data?.filter((item) => item.needsCheck).sort(byName) ?? []
  if (!items.length) return null
  const without = (item: StockItem) => (all: StockItem[]) => all.filter((i) => i.id !== item.id)

  return (
    <section className="tile notices">
      <h2>Ist das leer?</h2>
      <ul>
        {items.map((item) => (
          <Notice
            key={item.id}
            item={item}
            onEmpty={() => mutate(without(item), () => deleteStockItem(item.id))}
            onCorrect={(quantity) =>
              mutate(without(item), () => {
                const { name, bestBefore, bestBeforeEstimated } = item
                return replaceStockItem(item.id, { name, bestBefore, bestBeforeEstimated, ...quantity })
              })
            }
          />
        ))}
      </ul>
    </section>
  )
}

function Notice({ item, onEmpty, onCorrect }: {
  item: StockItem
  onEmpty: () => void
  onCorrect: (quantity: Pick<StockItem, 'amount' | 'unit'>) => void
}) {
  const [quantity, setQuantity] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseQuantity(quantity ?? '')
    if (parsed) onCorrect(parsed)
    else setInvalid(true)
  }

  return (
    <li className="row">
      <span>
        <strong>{item.name}</strong>{' '}
        <span className="muted">
          {item.amount === 0
            ? 'ist laut Bestand aufgebraucht.'
            : `wurde gebraucht. Im Bestand: ${formatAmount(readable(item)) || 'Menge unbekannt'}.`}
        </span>
      </span>
      <span className="spacer" />
      {quantity === null ? (
        <>
          <button className="button primary" onClick={onEmpty}>Ist leer</button>
          <button className="button" onClick={() => setQuantity(item.amount ? formatAmount(readable(item)) : '')}>
            Noch da
          </button>
        </>
      ) : (
        <form className="row" onSubmit={submit}>
          <label className="field">
            Wie viel?
            <input
              autoFocus
              value={quantity}
              maxLength={40}
              placeholder="z. B. 250 g"
              onChange={(event) => {
                setQuantity(event.target.value)
                setInvalid(false)
              }}
            />
          </label>
          <button className="button primary">Speichern</button>
          <button type="button" className="button quiet" onClick={() => setQuantity(null)}>Abbrechen</button>
          {invalid && <p className="error" role="alert">Schreibe die Menge wie „250 g“ oder „2 Dosen“.</p>}
        </form>
      )}
    </li>
  )
}
