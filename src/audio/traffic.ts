/** What other road users just did to the player, read from where they are. */
import type { ActorState, World } from '../sim/types.ts';
import type { Situation } from './reactions.ts';

/** Seconds standing beside traffic that count as patience. */
const PATIENT = 5;
/** Metres within which somebody who came out counts. */
const CAME_OUT = 25;

export class Traffic {
  /** Actors by id: metres to the right of the player last step. */
  private side = new Map<string, number>();
  private came: string | null = null;
  private since = -1;

  reset(): void {
    this.side.clear();
    this.came = null;
    this.since = -1;
  }

  watch(world: World): Situation[] {
    const { player, time } = world;
    const found: Situation[] = [];
    const stands = Math.abs(player.speed) < 0.2;
    let beside = false;
    for (const event of world.events) {
      if (event.type === 'mistake' || event.type === 'contact') this.came = null;
      else if (event.type === 'seen' && player.speed <= world.sight.vSafe) {
        const actor = world.actors.find((a) => a.id === event.actor);
        if (actor && Math.hypot(actor.x - player.x, actor.z - player.z) < CAME_OUT) this.came = actor.id;
      }
    }
    for (const actor of world.actors) {
      if (actor.type === 'walker' || actor.type === 'animal') continue;
      const { ahead, right, distance } = this.relative(world, actor);
      const facing = Math.cos(actor.heading - player.heading);
      const before = this.side.get(actor.id);
      this.side.set(actor.id, right);
      beside ||= distance < 30 && Math.abs(actor.speed) > 1;
      if (actor.id === this.came && (ahead < -3 || distance > CAME_OUT)) {
        this.came = null;
        found.push('nearMissGood');
      }
      const speed = Math.abs(actor.speed);
      const heavy = actor.type === 'bus' || actor.type === 'lorry';
      const twoWheels = actor.type === 'scooter' || actor.type === 'cycle';
      const inOurWay = ahead > 0 && Math.abs(right) < 1.2;
      if (heavy && speed > 8 && distance < 6) found.push('busRush');
      else if (speed > 4 && Math.abs(ahead) < 3 && Math.abs(right) < 2.2) found.push('nearMissOther');
      if (twoWheels && speed > 1 && facing < -0.5 && inOurWay && ahead < 15) found.push('wrongSide');
      if (facing > 0.7 && inOurWay && ahead < 10 && before !== undefined && Math.abs(before) > 2) found.push('cutsIn');
    }
    if (!stands || !beside || !player.engineOn) this.since = -1;
    else if (this.since < 0) this.since = time;
    else if (time - this.since >= PATIENT) found.push('waiting');
    return found;
  }

  private relative(world: World, actor: ActorState) {
    const { x, z, heading } = world.player;
    const dx = actor.x - x;
    const dz = actor.z - z;
    return {
      ahead: dx * Math.sin(heading) - dz * Math.cos(heading),
      right: dx * Math.cos(heading) + dz * Math.sin(heading),
      distance: Math.hypot(dx, dz),
    };
  }
}
