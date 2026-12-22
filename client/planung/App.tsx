import { useState } from 'react'
import { ThemeButton } from '../common/theme.tsx'
import { Lists } from './Lists.tsx'
import { Presets } from './Presets.tsx'
import { Settings } from './Settings.tsx'
import { Week } from './Week.tsx'

export function App() {
  const [tab, setTab] = useState<'week' | 'presets' | 'lists' | 'settings'>('week')
  return (
    <>
      <header className="bar">
        <h1>Planung</h1>
        <nav>
          <button aria-current={tab === 'week'} onClick={() => setTab('week')}>Woche</button>
          <button aria-current={tab === 'presets'} onClick={() => setTab('presets')}>Presets</button>
          <button aria-current={tab === 'lists'} onClick={() => setTab('lists')}>Einkauf</button>
          <button aria-current={tab === 'settings'} onClick={() => setTab('settings')}>Einstellungen</button>
        </nav>
        <span className="spacer" />
        <ThemeButton />
      </header>
      <main>
        {tab === 'week' && <Week />}
        {tab === 'presets' && <Presets />}
        {tab === 'lists' && <Lists />}
        {tab === 'settings' && <Settings />}
      </main>
    </>
  )
}
