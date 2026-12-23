import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import { z } from "zod";
import { Execution, Game } from "../game/Game";
import { execSnapshotType } from "../snapshot/ExecutionSnapshot";
import type { ExecRecord, SnapshotReader } from "../snapshot/SnapshotContext";
import { SpawnExecution } from "./SpawnExecution";

export class SpawnTimerExecution implements Execution {
  private mg: Game;

  init(mg: Game): void {
    this.mg = mg;
  }

  tick(): void {
    if (this.mg.ticks() > this.mg.config().numSpawnPhaseTurns()) {
      this.placeUndecided();
      this.mg.endSpawnPhase();
    }
  }

  /** Whoever hasn't picked a start gets one of the good ones left. */
  private placeUndecided(): void {
    const epoch = this.mg.epoch();
    if (epoch === null) return;
    const free = epoch.starts.filter(
      (t) =>
        !this.mg
          .allPlayers()
          .some(
            (p) =>
              p.spawnTile() !== undefined &&
              this.mg.manhattanDist(p.spawnTile()!, t) < 40,
          ),
    );
    for (const p of this.mg.allPlayers()) {
      if (p.type() !== PlayerType.Human || p.hasSpawned()) continue;
      this.mg.addExecution(new SpawnExecution(p.id(), p.info(), free.shift()));
    }
  }

  isActive(): boolean {
    return this.mg.inSpawnPhase();
  }

  activeDuringSpawnPhase(): boolean {
    return true;
  }

  snapshot(): ExecRecord {
    return SpawnTimerExecutionSnapshot.write({
      initialized: this.mg !== undefined,
    });
  }

  restoreSnapshot(s: SpawnTimerState, r: SnapshotReader): void {
    if (s.initialized) this.mg = r.game;
  }
}

const SpawnTimerStateSchema = z.object({ initialized: z.boolean() });
type SpawnTimerState = z.infer<typeof SpawnTimerStateSchema>;

export const SpawnTimerExecutionSnapshot = execSnapshotType({
  name: "SpawnTimer",
  version: 1,
  schema: SpawnTimerStateSchema,
  cls: () => SpawnTimerExecution,
});
