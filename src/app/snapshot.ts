/** What moves, kept for the last two steps so a picture can be drawn between them. */
export interface Snapshot {
  player: { x: number; y: number; z: number; heading: number; steer: number; pitch: number; roll: number; heave: number };
  actors: { x: number; y: number; z: number; heading: number; visible: boolean }[];
}

export function snapshot(): Snapshot {
  return {
    player: { x: 0, y: 0, z: 0, heading: 0, steer: 0, pitch: 0, roll: 0, heave: 0 },
    actors: [],
  };
}

export function copy(to: Snapshot, player: Snapshot['player'], actors: Snapshot['actors'], count = actors.length): void {
  const p = to.player;
  p.x = player.x;
  p.y = player.y;
  p.z = player.z;
  p.heading = player.heading;
  p.steer = player.steer;
  p.pitch = player.pitch;
  p.roll = player.roll;
  p.heave = player.heave;
  to.actors.length = count;
  for (let i = 0; i < count; i++) {
    const from = actors[i]!;
    const actor = (to.actors[i] ??= { x: 0, y: 0, z: 0, heading: 0, visible: false });
    actor.x = from.x;
    actor.y = from.y;
    actor.z = from.z;
    actor.heading = from.heading;
    actor.visible = from.visible;
  }
}
