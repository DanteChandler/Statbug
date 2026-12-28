export const TimeoutDots = ({ count }: { count: number }) => (
  <div style={{ display: "flex", gap: "3px", alignItems: "center" }}>
    {Array.from({ length: 7 }).map((_, i) => (
      <div
        key={i}
        style={{
          width: "6px",
          height: "6px",
          borderRadius: "50%",
          backgroundColor: i < count ? "#ffdd00" : "rgba(255,255,255,0.2)",
          transition: "background-color 0.4s"
        }}
      />
    ))}
  </div>
)
