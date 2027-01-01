import { useEffect, useState } from 'react'
import { addDays, dayMonth, dayRange, openSince, relativeDay, toIso, weekday } from '../../shared/dates.ts'
import { formatAmount } from '../../shared/ingredients.ts'
import type { Meal, Task } from '../../shared/types.ts'
import { mealsBetween, setMealDone, tasksForDay, updateTask } from '../common/api.ts'
import { patch, useLive, useNow } from '../common/live.ts'
import { LikeButton, usePresets } from '../common/presets.tsx'
import { RecipeButton } from '../common/recipe.tsx'
import { ThemeButton } from '../common/theme.tsx'
import { Check, DayPicker, Icon } from '../common/ui.tsx'
import { MealAlarm } from './MealAlarm.tsx'
import { StockNotices } from './StockNotices.tsx'
import { currentView, loadState, navigate, saveState, tick, type View } from './state.ts'

const NO_MEALS: Meal[] = []

/**
 * Die URL bleibt immer gleich. Die zuletzt aufgerufene Seite liegt im localStorage,
 * der Verlauf für „Zurück“ (auch die Geste des Tablets) im State der Browser-History.
 */
export function App() {
  const now = useNow()
  const today = toIso(now)
  const [state, setState] = useState(() => loadState(now))
  // Ab gestern, damit eine späte Mahlzeit auch nach Mitternacht noch bekannt ist.
  const { data } = useLive(mealsBetween(addDays(today, -1), addDays(today, 7)))
  const meals = data ?? NO_MEALS

  useEffect(() => {
    if (data) setState((s) => tick(s, now, data))
  }, [data, now])

  useEffect(() => saveState(state), [state])

  useEffect(() => {
    if (!history.state?.view) history.replaceState({ view: state.view, depth: 0 }, '')
    const onPop = (event: PopStateEvent) => {
      const view = event.state?.view as View | undefined
      if (view) setState((s) => navigate(s, view, new Date(), meals))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [state.view, meals])

  const view = currentView(state, now)

  function go(next: View) {
    const depth: number = history.state?.depth ?? 0
    // Blättern zwischen Tagen soll „Zurück“ nicht verlängern.
    if (next.page === view.page && !state.auto) history.replaceState({ view: next, depth }, '')
    else history.pushState({ view: next, depth: depth + 1 }, '')
    setState((s) => navigate(s, next, new Date(), meals))
  }

  const goToDay = (page: 'meals' | 'tasks') => (date: string) => go({ page, date: date === today ? null : date })

  if (view.page === 'dashboard') {
    return (
      <>
        <MealAlarm meals={meals} />
        <Dashboard
          now={now}
          meals={meals.filter((meal) => meal.date >= today && meal.date <= addDays(today, 6))}
          loaded={data !== undefined}
          onOpenMeals={goToDay('meals')}
          onOpenTasks={() => go({ page: 'tasks', date: null })}
        />
      </>
    )
  }

  const date = view.date ?? today
  return (
    <>
      <MealAlarm meals={meals} />
      <div className={`page ${view.page}`}>
        <header>
          <button className="button home" onClick={() => go({ page: 'dashboard' })}>
            <Icon name="home" /> Dashboard
          </button>
          {(state.auto || history.state?.depth > 0) && (
            <button
              className="button quiet"
              onClick={() => (state.auto ? setState((s) => navigate(s, s.view, new Date(), meals)) : history.back())}
            >
              <Icon name="left" /> Zurück
            </button>
          )}
          <span className="spacer" />
          <DayPicker date={date} today={today} onChange={goToDay(view.page)} />
        </header>
        <h1>
          {view.page === 'meals' ? 'Mahlzeiten' : 'Aufgaben'}
          <span className="muted"> {relativeDay(date, today)}, {dayMonth(date)}</span>
        </h1>
        {view.page === 'meals' && <StockNotices />}
        {view.page === 'meals' ? <MealDay date={date} /> : <TaskList date={date} today={today} />}
      </div>
    </>
  )
}

function Dashboard({ now, meals, loaded, onOpenMeals, onOpenTasks }: {
  now: Date
  meals: Meal[]
  loaded: boolean
  onOpenMeals: (date: string) => void
  onOpenTasks: () => void
}) {
  const today = toIso(now)
  const days = dayRange(today, 7)
    .map((date) => ({ date, meals: meals.filter((meal) => meal.date === date) }))
    .filter((day) => day.meals.length > 0)

  return (
    <div className="dashboard">
      <header>
        <h1>{weekday(today)}, {dayMonth(today)}</h1>
        <span className="spacer" />
        <ThemeButton />
        <time>{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</time>
      </header>
      <StockNotices />
      <section className="tile meals">
        <h2>Mahlzeiten</h2>
        {loaded && days.length === 0 && <p className="empty">Für die nächsten 7 Tage ist nichts geplant.</p>}
        <ul className="days">
          {days.map((day) => (
            <li key={day.date}>
              <button onClick={() => onOpenMeals(day.date)}>
                <span className="day-name">
                  <strong>{relativeDay(day.date, today)}</strong>
                  <span className="muted">{dayMonth(day.date)}</span>
                </span>
                <span className="day-meals">
                  {day.meals.map((meal) => (
                    <span key={meal.id} className={meal.done ? 'is-done' : undefined}>
                      <time>{meal.time}</time> {meal.name}
                    </span>
                  ))}
                </span>
                <Icon name="right" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="tile tasks">
        <div className="tile-head">
          <h2>Aufgaben heute</h2>
          <button className="button" onClick={onOpenTasks}>
            Andere Tage <Icon name="right" />
          </button>
        </div>
        <TaskList date={today} today={today} />
      </section>
    </div>
  )
}

function TaskList({ date, today }: { date: string; today: string }) {
  const { data: tasks, mutate } = useLive(tasksForDay(date, today))
  if (tasks?.length === 0) return <p className="empty">Für diesen Tag sind keine Aufgaben geplant.</p>
  return (
    <ul className="task-list">
      {tasks?.map((task) => (
        <li key={task.id}>
          <Check
            checked={task.done}
            onChange={(done) => mutate(patch<Task>(task.id, { done }), () => updateTask(task.id, { done }))}
          >
            {task.title}
            {task.date < date && <small>{openSince(task.date, today)}</small>}
            {task.notes && <small>{task.notes}</small>}
          </Check>
        </li>
      ))}
    </ul>
  )
}

function MealDay({ date }: { date: string }) {
  const { data: meals, mutate } = useLive(mealsBetween(date, date))
  const presets = usePresets()
  if (meals?.length === 0) return <p className="empty">Für diesen Tag sind keine Mahlzeiten geplant.</p>
  return (
    <ul className="meal-list">
      {meals?.map((meal) => (
        <li key={meal.id} className="tile">
          <div className="tile-head">
            <time>{meal.time}</time>
            <LikeButton meal={meal} live={presets} />
          </div>
          <Check
            checked={meal.done}
            onChange={(done) => mutate(patch<Meal>(meal.id, { done }), () => setMealDone(meal.id, done))}
          >
            {meal.name}
          </Check>
          {meal.ingredients.length > 0 && (
            <ul className="ingredients">
              {meal.ingredients.map((ingredient, i) => (
                <li key={i}>
                  <span className="muted">{formatAmount(ingredient)}</span> {ingredient.name}
                </li>
              ))}
            </ul>
          )}
          <RecipeButton recipe={meal} />
        </li>
      ))}
    </ul>
  )
}
