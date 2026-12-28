import { useState } from "react"

const weekDays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

// Month view of how many NBA games are played each day
export const ScheduleCalendar = ({
  gameCounts,
  loading
}: {
  gameCounts: Record<string, number>
  loading: boolean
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
    <div
      style={{
        marginTop: "20px",
        borderTop: "1px solid #333",
        paddingTop: "15px"
      }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px"
        }}>
        <h2
          style={{
            margin: 0,
            fontSize: "16px",
            color: "white"
          }}>
          Schedule
        </h2>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px"
          }}>
          <button
            onClick={handlePrevMonth}
            title="Previous Month"
            style={{
              backgroundColor: "#1a1a24",
              color: "white",
              border: "1px solid #333",
              borderRadius: "4px",
              padding: "4px 8px",
              cursor: "pointer",
              fontSize: "12px"
            }}>
            ◀
          </button>
          <span
            style={{
              fontWeight: "bold",
              fontSize: "13px",
              color: "#00ff00",
              minWidth: "110px",
              textAlign: "center"
            }}>
            {monthName} {calYear}
          </span>
          <button
            onClick={handleNextMonth}
            title="Next Month"
            style={{
              backgroundColor: "#1a1a24",
              color: "white",
              border: "1px solid #333",
              borderRadius: "4px",
              padding: "4px 8px",
              cursor: "pointer",
              fontSize: "12px"
            }}>
            ▶
          </button>
        </div>
      </div>

      {loading ? (
        <div
          style={{
            textAlign: "center",
            color: "#888",
            padding: "20px 0",
            fontSize: "12px"
          }}>
          Loading calendar schedule...
        </div>
      ) : (
        <div>
          {/* Weekday headers */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: "3px",
              textAlign: "center",
              fontSize: "10px",
              fontWeight: "bold",
              color: "#888",
              marginBottom: "6px"
            }}>
            {weekDays.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          {/* Days Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: "3px"
            }}>
            {/* Blank cells before day 1 */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`blank-${i}`} style={{ height: "42px" }} />
            ))}

            {/* Day cells */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1
              const dateKey = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`
              const count = gameCounts[dateKey] || 0
              const isToday = isCurrentMonthThisMonth && todayDate === dayNum

              return (
                <div
                  key={dateKey}
                  style={{
                    height: "42px",
                    backgroundColor: isToday
                      ? "#1b2e1f"
                      : count > 0
                        ? "#142318"
                        : "#14141c",
                    border: isToday
                      ? "1.5px solid #00ff00"
                      : count > 0
                        ? "1px solid #23482d"
                        : "1px solid #252533",
                    borderRadius: "4px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "2px",
                    boxSizing: "border-box"
                  }}>
                  <span
                    style={{
                      fontSize: "10px",
                      fontWeight: isToday ? "bold" : "normal",
                      color: isToday ? "#00ff00" : count > 0 ? "#fff" : "#666",
                      lineHeight: 1
                    }}>
                    {dayNum}
                  </span>
                  {count > 0 ? (
                    <span
                      style={{
                        fontSize: "7.5px",
                        color: "#00ff00",
                        fontWeight: "bold",
                        lineHeight: 1.1,
                        marginTop: "3px",
                        textAlign: "center",
                        whiteSpace: "nowrap"
                      }}>
                      {count === 1 ? "1 game" : `${count} games`}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
