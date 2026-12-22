import { useState } from 'react'
import { ThemeButton } from '../common/theme.tsx'
import { StockPanel } from '../common/stock.tsx'
import { Icon } from '../common/ui.tsx'
import { Lists } from './Lists.tsx'
import { Presets } from './Presets.tsx'
import { Settings } from './Settings.tsx'
import { Week } from './Week.tsx'

export function App() {
  const [tab, setTab] = useState<'week' | 'presets' | 'lists' | 'stock' | 'settings'>('week')
  return (
    <>
      <header className="bar">
        <h1>Planung</h1>
        <nav>
          <button aria-current={tab === 'week'} onClick={() => setTab('week')}>Woche</button>
          <button aria-current={tab === 'presets'} onClick={() => setTab('presets')}>Presets</button>
          <button aria-current={tab === 'lists'} onClick={() => setTab('lists')}>Einkauf</button>
          <button aria-current={tab === 'stock'} onClick={() => setTab('stock')}>Bestand</button>
          <button
            className="settings"
            aria-label="Einstellungen"
            title="Einstellungen"
            aria-current={tab === 'settings'}
            onClick={() => setTab('settings')}
          >
            <Icon name="gear" />
          </button>
        </nav>
        <span className="spacer" />
        <ThemeButton />
      </header>
      <main>
        {tab === 'week' && <Week />}
        {tab === 'presets' && <Presets />}
        {tab === 'lists' && <Lists />}
        {tab === 'stock' && (
          <div className="lists">
            <StockPanel />
          </div>
        )}
        {tab === 'settings' && <Settings />}
      </main>
    </>
  )
}
