// A complete level 1.4 example, to check the level types.
// `npm run typecheck` is what proves that the types accept it.
import { expect, test } from 'vitest';
import type { Level } from '../../src/sim/types.ts';

const level: Level = {
  "schema": 1,
  "id": "1.4",
  "title": "level.1_4.title",
  "errand": "level.1_4.errand",
  "cargo": "flowers",
  "roads": ["runin-P05", "P05"],
  "profile": {
    "P05": {
      "smooth": 5,
      "width": 3.8,
      "grade": [[0, -4], [40, -6], [150, -6], [232, -3]],
      "shoulder": [{ "side": "bendOutside", "from": 45, "to": 125, "width": 1.4, "surface": "firm" }]
    }
  },
  "blockers": [
    { "id": "bank", "type": "bank", "piece": "P05", "from": 50, "to": 135, "side": "bendInside", "back": 2.0, "height": 2.6 }
  ],
  "props": [
    { "id": "bendSign", "type": "sign.bendRight", "piece": "runin-P05", "s": 72, "side": "left", "passes": ["A", "B"] },
    { "id": "mirror", "type": "roadMirror", "piece": "P05", "s": 98, "side": "bendOutside", "height": 2.3, "passes": ["A", "B"] },
    { "id": "mirrorBroken", "type": "roadMirror.broken", "piece": "P05", "s": 98, "side": "bendOutside", "height": 2.3, "passes": ["C"] }
  ],
  "defaults": {
    "vehicle": "small",
    "otherSpeedKmh": 15,
    "otherDelay": 1.0,
    "otherBrake": 3.5,
    "vSafe": { "delay": 1.5, "brake": 3.5, "share": 0.5, "gap": 2 }
  },
  "passes": [
    {
      "id": "A",
      "prompted": true,
      "path": [{ "piece": "runin-P05" }, { "piece": "P05" }],
      "start": { "piece": "runin-P05", "s": 5, "t": -0.75, "kmh": 25 },
      "restart": { "piece": "P05", "s": 12, "t": -0.75, "kmh": 25 },
      "bend": { "piece": "P05", "line": 72, "exit": 118 },
      "camera": [
        { "at": { "toBend": 100 }, "view": "tilted" },
        { "at": { "toBend": 60 }, "view": "driver", "lockUntil": "exitVisible" }
      ],
      "beats": [
        { "when": { "toBend": 100 }, "do": [{ "hint": "bend.what_is_behind" }, { "pulseHidden": true }, { "cue": "stopStrip" }] },
        { "when": { "toBend": 60 }, "do": [{ "hint": "bend.slow_on_straight" }, { "glow": "brake" }] },
        { "when": { "toBend": 40 }, "do": [{ "hint": "bend.keep_left" }, { "glow": "leftEdge" }] },
        { "when": { "toBend": 30 }, "do": [{ "hint": "bend.one_horn" }, { "glow": "horn" }] },
        { "when": { "toBend": 28 }, "do": [{ "quiet": 3 }] },
        { "when": { "toBend": 20 }, "do": [{ "hint": "bend.no_answer" }] },
        { "when": { "toBend": 15 }, "do": [{ "hint": "bend.mirror_warns" }, { "glow": "mirror" }] },
        { "when": { "seen": "other" }, "do": [{ "hint": "bend.brake_stay_left" }] },
        { "when": { "bothStopped": "other" }, "do": [{ "hint": "bend.let_them_up" }, { "send": "other", "go": "passPlayer" }] },
        { "when": { "clearOf": "other" }, "do": [{ "hint": "bend.real_is_harder" }, { "view": "valley" }] }
      ],
      "variants": [
        { "id": "guided-car", "weight": 1, "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -12 }, "after": "stopAndWait" }
        ] }
      ],
      "end": { "piece": "P05", "s": 225 }
    },
    {
      "id": "B",
      "prompted": true,
      "path": [{ "piece": "P05" }],
      "start": { "piece": "P05", "s": 12, "t": -0.75, "kmh": 25 },
      "restart": { "piece": "P05", "s": 12, "t": -0.75, "kmh": 25 },
      "bend": { "piece": "P05", "line": 72, "exit": 118 },
      "camera": [{ "at": { "toBend": 60 }, "view": "driver", "lockUntil": "exitVisible" }],
      "beats": [
        { "when": { "toBend": 58 }, "do": [{ "hint": "bend.new_day" }, { "cue": "stopStrip" }] },
        { "when": { "toBend": 30 }, "do": [{ "cue": "off" }] }
      ],
      "variants": [
        { "id": "nothing", "weight": 1, "actors": [] },
        { "id": "reply-car", "weight": 1, "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -12 }, "replyToHorn": 1.2, "after": "passPlayer" }
        ] },
        { "id": "silent-scooter", "weight": 1, "actors": [
          { "id": "other", "type": "scooter", "heading": "oncoming", "t": -0.3, "meetAt": { "playerToBend": -10 }, "after": "moveLeftAndPass" }
        ] },
        { "id": "reply-late", "weight": 1, "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -46 }, "replyToHorn": 1.5, "after": "passPlayer" }
        ] },
        { "id": "wide-lorry", "weight": 1, "actors": [
          { "id": "other", "type": "lorry", "heading": "oncoming", "parkedAt": { "piece": "P05", "s": 116 }, "after": "reverseClear" }
        ] }
      ],
      "end": { "piece": "P05", "s": 200 }
    },
    {
      "id": "C",
      "prompted": false,
      "path": [{ "piece": "P05", "rev": true }],
      "start": { "piece": "P05", "rev": true, "s": 54, "t": -0.75, "kmh": 20 },
      "restart": { "piece": "P05", "rev": true, "s": 54, "t": -0.75, "kmh": 20 },
      "bend": { "piece": "P05", "rev": true, "line": 114, "exit": 160 },
      "holdOnSlope": true,
      "camera": [{ "at": { "toBend": 60 }, "view": "driver", "lockUntil": "exitVisible" }],
      "beats": [],
      "variants": [
        { "id": "waits", "weight": 1, "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -16 }, "after": "stopAndWait" }
        ] },
        { "id": "does-not-wait", "weight": 1, "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -16 }, "after": "passPlayer" }
        ] },
        { "id": "walker", "weight": 1, "actors": [
          { "id": "walker", "type": "walker", "heading": "oncoming", "side": "bendInside", "meetAt": { "playerToBend": -14 }, "after": "walkOn" }
        ] },
        { "id": "rain", "weight": 1, "weather": "rain", "actors": [
          { "id": "other", "type": "car", "heading": "oncoming", "meetAt": { "playerToBend": -16 }, "replyToHorn": 1.2, "replyAudible": false, "after": "stopAndWait" }
        ] },
        { "id": "nothing", "weight": 1, "actors": [] }
      ],
      "end": { "piece": "P05", "rev": true, "s": 210 }
    }
  ],
  "rules": [
    { "type": "tooFast", "from": { "toBend": 5 }, "until": "exitVisible", "factor": 1.15, "hold": 0.5, "then": "rewind", "text": "bend.too_fast", "ifHorn": "bend.horn_not_clear", "reveal": "sightVersusStop" },
    { "type": "speedUpAfterHorn", "gainKmh": 4, "within": 5, "until": "exitVisible", "then": "note", "text": "bend.silence_tells_nothing" },
    { "type": "overCentre", "by": 0.3, "hold": 0.7, "zone": "bend", "then": "rewind", "text": "bend.their_space" },
    { "type": "offRoad", "by": 0.2, "then": "rewind", "text": "bend.brake_first" },
    { "type": "swerve", "steer": 0.6, "within": 1, "ofSeeing": "other", "brakeUnder": 0.2, "then": "rewind", "text": "bend.brake_first" },
    { "type": "contact", "then": "rewind", "text": "contact.generic" },
    { "type": "wentFirst", "passes": ["A", "B"], "before": "other", "moved": 1, "then": "note", "text": "bend.downhill_waits" },
    { "type": "hornOveruse", "then": "note", "text": "bend.noise" },
    { "type": "stoppedWithoutNeed", "zone": "bend", "seconds": 6, "then": "note", "text": "bend.choose_where" },
    { "type": "noShortHorn", "then": "mention", "text": "bend.short_horn" }
  ],
  "stars": {
    "safe": { "passes": ["C"], "rewinds": 0 },
    "careful": [
      { "type": "brakingDoneBefore", "toBend": 0 },
      { "type": "keptLeft", "share": 0.9, "zone": "bend" },
      { "type": "noHornOveruse" }
    ]
  }
};

test('level 1.4 has three passes and eleven variants', () => {
  expect(level.passes.map((pass) => pass.id)).toEqual(['A', 'B', 'C']);
  expect(level.passes.flatMap((pass) => pass.variants)).toHaveLength(11);
});
