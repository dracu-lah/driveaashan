/** What a step of the world reports. */
import type { TextKey, ActorId, Door, LookTarget } from './base.ts';
import type { Action } from './level.ts';
import type { Mistake } from './state.ts';

export type SimEvent =
  | { type: 'contact'; with: string; part: 'front' | 'frontCorner' | 'side' | 'rearSide' | 'rear' }
  | { type: 'stall' }
  | { type: 'look'; target: LookTarget }
  | { type: 'hint'; text: TextKey }
  /** Any beat action other than a hint. */
  | { type: 'action'; action: Exclude<Action, { hint: TextKey }> }
  | { type: 'seen'; actor: ActorId }
  /** A horn from another road user. `audible` false: show and play nothing. */
  | { type: 'hornReply'; actor: ActorId; audible: boolean }
  /** Another road user flashes its lights. */
  | { type: 'flash'; actor: ActorId }
  | { type: 'wheelLift' }
  | { type: 'gripLost' }
  | { type: 'footDown' }
  /** Air pressure has fallen under the warning, or under where the parking brake comes on. */
  | { type: 'airLow' }
  | { type: 'airLock' }
  | { type: 'door'; door: Door }
  | { type: 'board'; actor: ActorId }
  | { type: 'alight'; actor: ActorId }
  | { type: 'mistake'; mistake: Mistake }
  /** See `DoubleStop`. */
  | { type: 'doubleStop'; stage: 'brake' | 'stopped' }
  | { type: 'sceneDone' };
