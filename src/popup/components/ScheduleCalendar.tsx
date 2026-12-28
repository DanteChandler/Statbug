import { useState } from "react"

const weekDays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

// Month view of how many NBA games are played each day
export const ScheduleCalendar = ({
  gameCounts,
  loading,
  failed
}: {
  gameCounts: Record<string, number>
  loading: boolean
  failed: boolean
}) => {
  const [calendarDate, setCalendarDate] = useState(() => new Date())

  const handlePrevMonth = () => {
    setCalendarDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
    )
  }

  const handleNextMonth = () => {
    setCalendarDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
    )
  }

  const calYear = calendarDate.getFullYear()
  const calMonth = calendarDate.getMonth()
  const monthName = calendarDate.toLocaleString("default", { month: "long" })
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay()

  const today = new Date()
  const isCurrentMonthThisMonth =
    today.getFullYear() === calYear && today.getMonth() === calMonth
  const todayDate = today.getDate()

  return (
    <>
      <div className="month">
        <button
          className="button"
          onClick={handlePrevMonth}
          title="Previous Month">
          ‹
        </button>
        <span>
          {monthName} {calYear}
        </span>
        <button className="button" onClick={handleNextMonth} title="Next Month">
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
        <div className="days">
          {weekDays.map((d) => (
            <div key={d} className="weekday">
              {d}
            </div>
          ))}
          {/* Blank cells before day 1 */}
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`blank-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1
            const dateKey = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`
            const count = gameCounts[dateKey] || 0
            const isToday = isCurrentMonthThisMonth && todayDate === dayNum
            return (
              <div
                key={dateKey}
                className={`day${count > 0 ? " has-games" : ""}${isToday ? " today" : ""}`}>
                <span>{dayNum}</span>
                {count > 0 && (
                  <small>{count === 1 ? "1 game" : `${count} games`}</small>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
