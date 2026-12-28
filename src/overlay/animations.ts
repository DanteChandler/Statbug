// Keyframes for the top bar's stat flashes and streak labels
export const OVERLAY_KEYFRAMES = `
          @keyframes streakLabelPop {
            0% { transform: scale(1); }
            25% { transform: scale(1.18); }
            100% { transform: scale(1); }
          }
          @keyframes ptsPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.18); color: #00ff00; }
            100% { transform: scale(1); }
          }
          @keyframes statGreenPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #00ff00; text-shadow: 0 0 8px #00ff00; }
            100% { transform: scale(1); }
          }
          @keyframes statPurplePulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #b45cff; text-shadow: 0 0 8px #b45cff; }
            100% { transform: scale(1); }
          }
          @keyframes statRedPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #ff4757; text-shadow: 0 0 8px #ff4757; }
            100% { transform: scale(1); }
          }
          @keyframes statYellowPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #ffdd00; text-shadow: 0 0 8px #ffdd00; }
            100% { transform: scale(1); }
          }
          @keyframes statBluePulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #00ccff; text-shadow: 0 0 8px #00ccff; }
            100% { transform: scale(1); }
          }
        `
