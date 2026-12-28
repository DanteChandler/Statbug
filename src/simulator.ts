// Offline NBA Game Simulator (LAL vs. BOS) for Developer Testing
// Plays the script in simulator-script.ts on a timer.

import {
  applySimStep,
  buildSimFantasySnapshot,
  buildSimPayload,
  createSimState,
  SIM_STEP_COUNT
} from "./simulator-script"
import type { FantasySnapshot } from "./types"

export class GameSimulator {
  private tickIndex = 0
  private state = createSimState()
  private timer: ReturnType<typeof setInterval> | null = null
  private active = false

  public isRunning(): boolean {
    return this.active
  }

  public start(onTick: (payload: any) => void): void {
    this.stop()
    this.active = true
    this.tickIndex = 0
    this.state = createSimState()

    // Send immediate first tick
    onTick(this.generatePayload())

    this.timer = setInterval(() => {
      this.tickIndex = (this.tickIndex + 1) % SIM_STEP_COUNT
      applySimStep(this.state, this.tickIndex)
      onTick(this.generatePayload())
    }, 3500)
  }

  public stop(): void {
    this.active = false
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  public getFantasySnapshot(): FantasySnapshot {
    return buildSimFantasySnapshot(this.state, this.tickIndex)
  }

  public generatePayload(): any {
    return buildSimPayload(this.state, this.tickIndex)
  }
}

export const simulator = new GameSimulator()
