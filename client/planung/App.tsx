import { useState } from 'react'
import { supabase } from '../common/supabase.ts'
import { ThemeButton } from '../common/theme.tsx'
import { Lists } from './Lists.tsx'
import { Week } from './Week.tsx'

export function App() {
  const [tab, setTab] = useState<'week' | 'lists'>('week')
  return (
    <>
      <header className="bar">
        <h1>Planung</h1>
        <nav>
          <button aria-current={tab === 'week'} onClick={() => setTab('week')}>Woche</button>
          <button aria-current={tab === 'lists'} onClick={() => setTab('lists')}>Einkaufslisten</button>
        </nav>
        <span className="spacer" />
        <ThemeButton />
        <button className="button quiet" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Abmelden</button>
      </header>
      <main>{tab === 'week' ? <Week /> : <Lists />}</main>
    </>
  )
}
