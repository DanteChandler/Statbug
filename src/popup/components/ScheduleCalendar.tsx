import { useState } from "react"

import { teamName } from "~nba/teams"
import { TeamLogo } from "~shared/TeamLogo"
import type { LeagueSchedule } from "~shared/types"

import { startTimeLabel } from "../game-status"

const weekDays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

const dateKeyOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

const countLabel = (count: number) =>
  count === 1 ? "1 game" : `${count} games`

// Month view of the NBA schedule; choosing a day lists its games
export const ScheduleCalendar = ({
  schedule,
  loading,
  failed
}: {
  schedule: LeagueSchedule
  loading: boolean
  failed: boolean
}) => {
  const [today] = useState(() => new Date())
  // The month on show (always its first day), and the chosen day
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  )
  const [chosen, setChosen] = useState(today)

  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const moveMonth = (by: number) => setMonth(new Date(year, monthIndex + by, 1))
  const chosenGames = schedule[dateKeyOf(chosen)] ?? []

  return (
    <>
      <div className="month">
        <button
          className="button"
          onClick={() => moveMonth(-1)}
          title="Previous Month">
          ‹
        </button>
        <span>
          {month.toLocaleString("default", { month: "long" })} {year}
        </span>
        <button
          className="button"
          onClick={() => moveMonth(1)}
          title="Next Month">
          ›
        </button>
      </div>

      {loading ? (
        <p className="muted">Loading schedule...</p>
      ) : failed ? (
        <p className="error">
          Couldn't load the schedule from NBA.com. Close and reopen Statbug to
          try again.
        </p>
      ) : (
        <>
          <div className="days">
            {weekDays.map((d) => (
              <div key={d} className="weekday">
                {d}
              </div>
            ))}
            {/* Blank cells before day 1 */}
            {Array.from({ length: month.getDay() }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const date = new Date(year, monthIndex, i + 1)
              const key = dateKeyOf(date)
              const count = schedule[key]?.length ?? 0
              const isToday = key === dateKeyOf(today)
              return (
                <button
                  key={key}
                  className={`day${count > 0 ? " has-games" : ""}${isToday ? " today" : ""}`}
                  aria-pressed={key === dateKeyOf(chosen)}
                  aria-current={isToday ? "date" : undefined}
                  onClick={() => setChosen(date)}>
                  <span>{i + 1}</span>
                  {count > 0 && <small>{countLabel(count)}</small>}
                </button>
              )
            })}
          </div>

          <section className="day-games">
            <h2>
              {chosen.toLocaleDateString("default", {
                weekday: "long",
                month: "long",
                day: "numeric"
              })}
            </h2>
            {chosenGames.length === 0 ? (
              <p className="muted">No games this day.</p>
            ) : (
              chosenGames.map((game) => (
                <div key={`${game.away}-${game.home}`} className="scheduled">
                  <TeamLogo tricode={game.away} size={20} />
                  <span>{teamName(game.away)}</span>
                  <span className="muted">at</span>
                  <TeamLogo tricode={game.home} size={20} />
                  <span>{teamName(game.home)}</span>
                  <span className="status">
                    {startTimeLabel(game.startsAt)}
                  </span>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </>
  )
}
