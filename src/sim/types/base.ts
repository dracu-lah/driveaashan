/** Identifiers and small choices that the other type files share. */

/** Key into the text files, such as `bend.one_horn`. */
export type TextKey = string;
export type PieceId = string;
export type ActorId = string;
/** A key of `VEHICLES`. */
export type VehicleId = string;
export type Gearbox = 'auto' | 'choose' | 'manual';
export type PathHelp = 'full' | 'light' | 'off';
export type Weather = 'dry' | 'rain';
export type Indicator = 'off' | 'left' | 'right';
export type Beam = 'dip' | 'high';
export type Selector = 'D' | 'N' | 'R' | 'P';
export type GearRequest = Selector | 'up' | 'down' | number;
export type Door = 'open' | 'closed';
export type LookTarget =
  | 'insideMirror'
  | 'leftMirror'
  | 'rightMirror'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'rear'
  | 'roadMirror';
export type View = 'tilted' | 'driver' | 'top' | 'reveal' | 'reverse' | 'valley';

export type Lang = 'en' | 'ml';
