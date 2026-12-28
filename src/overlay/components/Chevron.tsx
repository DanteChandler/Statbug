// Points down, and up when open. Drawn rather than typed: a text arrow isn't
// centered in its box, so it drifts sideways and down as it turns.
export const Chevron = ({ isOpen }: { isOpen: boolean }) => (
  <svg
    className="statbug-chevron"
    width="8"
    height="8"
    viewBox="0 0 8 8"
    aria-hidden="true"
    style={{
      display: "block",
      flex: "none",
      transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
      transformOrigin: "50% 50%",
      transition: "transform 0.2s"
    }}>
    <path d="M0 1.5h8L4 6.5z" fill="rgba(255,255,255,0.5)" />
  </svg>
)
