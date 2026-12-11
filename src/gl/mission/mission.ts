/**
 * The light scene behind the mission copy: a dark flat grid and the glass X's outline,
 * drawn with the flat dive camera once the diagonal wipe reveals it. Spec m8 §6–§7.
 */
import type { FrameContext, Stage, StageLayer } from '../stage';
import type { GlassX } from '../hero/glass-x';
import { GridTunnel } from '../hero/grid';

/** The grid's size in world units; it covers the whole ortho view at every aspect. */
const GRID_SIZE = 14.8;

export class MissionScene implements StageLayer {
  readonly grid = new GridTunnel({ dark: true, cylinder: false });

  constructor(
    private stage: Stage,
    private glass: GlassX,
  ) {
    // Set once: the ortho view doesn't change size in world units, so stage resizes are ignored.
    this.grid.resize(GRID_SIZE);
    stage.missionScene.add(this.grid.group, glass.outlineGroup);
  }

  update({ stage }: FrameContext): void {
    // Full-strength page scroll: lines drift up, crosses down (the hero grid uses ×0.1).
    this.grid.setScroll(stage.missionScroll);
  }

  dispose(): void {
    this.stage.missionScene.remove(this.grid.group, this.glass.outlineGroup);
    this.grid.dispose();
  }
}
