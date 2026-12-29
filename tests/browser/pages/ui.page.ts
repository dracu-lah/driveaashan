/** Test page only, never built into the game. `?screen=&lang=&long=1&hand=left&big=1&larger=1`. */
import type { Offline } from '../../../src/app/offline.ts';
import { createI18n, type I18n, type Lang } from '../../../src/app/i18n.ts';
import { defaultData } from '../../../src/app/save.ts';
import { showBoard } from '../../../src/ui/map/board.tsx';
import { showRouteMap } from '../../../src/ui/map/index.tsx';
import { createInput, type Input } from '../../../src/input/index.ts';
import { chooseLanguage } from '../../../src/ui/start/index.tsx';
import { CAR_MANUAL, createUi, rideControls, type HudState, type RideId, type Ui, type UiEvent } from '../../../src/ui/index.ts';

declare global {
  interface Window {
    ui: Ui;
    input: Input;
    events: UiEvent[];
    /** Merges into the fixed state and draws it. */
    drive(patch: Partial<HudState>): void;
  }
}

const query = new URLSearchParams(location.search);
const settings = defaultData().settings;
settings.leftHanded = query.get('hand') === 'left';
settings.biggerAndSlower = query.has('big');
settings.largerControls = query.has('larger');
settings.textSize = query.get('text') === 'large' ? 'large' : 'normal';

const base = createI18n((query.get('lang') ?? 'en') as Lang);
const english = createI18n('en');
/** Lines padded to 1.6 times the English length, to leave room for real Malayalam. */
const pad = (text: string, key: string): string => {
  const wanted = Math.ceil(english.t(key).length * 1.6);
  let out = text;
  while (out.length < wanted) out += ` ${text}`;
  return out.slice(0, Math.max(wanted, text.length)).trim();
};
const i18n: I18n = query.has('long')
  ? {
      get lang() {
        return base.lang;
      },
      set lang(value) {
        base.lang = value;
      },
      line: (key) => base.line(key),
      t: (key, params) => pad(base.t(key, params), key),
      short: (key, params) => base.short(key, params),
    }
  : base;

window.events = [];
window.input = createInput({ onView: () => window.events.push({ type: 'view' }) });
/** `?ride` alone is a motorcycle with gears; `?ride=bus&gears=manual` names one. */
const ride = query.has('ride') ? ((query.get('ride') || 'motorcycle') as RideId) : undefined;
const clutch = query.get('ride') ? query.get('gears') === 'manual' : true;
window.ui = createUi(document.querySelector('#ui')!, {
  i18n,
  settings,
  input: window.input,
  on: (event) => window.events.push(event),
  controls: ride ? rideControls(ride, clutch) : query.has('manual') ? CAR_MANUAL : undefined,
  ride,
  splitBrakes: () => ride === 'scooter' || ride === 'motorcycle',
  beam: query.has('night') ? () => 'dip' : undefined,
});

const state: HudState = {
  time: 0,
  kmh: 24,
  steer: 0,
  throttle: 0,
  selector: 'D',
  gear: 1,
  indicator: 'off',
  hint: { key: 'bend.slow_on_straight' },
};
window.drive = (patch) => window.ui.hud.update(Object.assign(state, patch));
window.drive({});

const screen = query.get('screen');
if (screen === 'title') {
  chooseLanguage(document.querySelector('.vd-ui')!, {
    i18n,
    current: null,
    offline: { canInstall: query.has('offers'), updateReady: query.has('offers'), onChange: () => () => {}, check() {}, install() {}, update() {} } as unknown as Offline,
    settings: () => window.events.push({ type: 'settingsClosed' }),
    pick: (lang) => window.events.push({ type: 'settings', lang } as unknown as UiEvent),
  });
} else if (screen === 'pause') {
  window.ui.showPause({ title: 'level.1_4.title', noted: ['bend.keep_left', 'bend.let_them_up', 'bend.one_horn'] });
} else if (screen === 'rewind') {
  window.ui.showRewind({
    explain: 'bend.too_fast',
    next: 'next.tooFast',
    params: { speed: 20 },
    metres: { seen: 18, needed: 30, passing: 14 },
    count: Number(query.get('count') ?? 1),
    contact: query.has('contact'),
    watch: true,
    help: true,
    card: query.has('card') ? { color: 'red', word: 'card.red', about: 'card.act.look', first: 'card.first.yellow' } : undefined,
    bars: { seen: 0.55, needed: 1, passing: 0.45 },
    speedKmh: 24,
    dial: query.has('dial') ? { value: 0.8, limit: 0.4 } : undefined,
  });
} else if (screen === 'replay') {
  window.ui.showReplay({ seatOffered: true, seated: true, playing: false, still: true, line: 'rewind.first_sight', marks: { first: 0.6, tap: 0.85 } });
} else if (screen === 'stop') {
  window.ui.showStop({ speaker: 'stop.name.aasan', lines: ['stop.shout'], step: 'next' });
} else if (screen === 'results') {
  window.ui.showResults({
    headline: 'level.1_4.errand',
    title: 'level.1_4.title',
    // `?lost`: the Safe star went on a rewind.
    lost: query.has('lost') ? { what: 'bend.keep_left', part: 2 } : undefined,
    stars: { finished: { got: true }, safe: { got: true }, careful: { got: false, note: 'bend.keep_left' } },
    limit: 'level.1_4.limit',
    help: ['path', 'limiter'],
    ask: 'bend.what_is_behind',
    glovebox: [
      { color: 'green', word: 'card.green', about: 'card.act.look' },
      { color: 'yellow', word: 'card.yellow', about: 'card.act.speed' },
    ],
    canPractise: true,
  });
} else if (screen === 'settings') {
  window.ui.showSettings();
} else if (screen === 'townmap') {
  // `?n=10` stands for the whole chapter; only its first levels are built.
  const n = Number(query.get('n') ?? 10);
  showRouteMap(window.ui.hud.element.parentElement!, {
    i18n,
    stops: Array.from({ length: n }, (_, at) => ({
      n: at + 1, id: `town.${at + 1}`, title: 'level.town_1.title', errand: 'level.town_1.errand', stars: at < 2 ? 3 - at : 0,
      next: at === 2 % n, comeBack: false, resumes: false, chapter: false,
    })),
    vehicles: { chosen: 'larger', largerAfter: null },
    page: { town: true, turn: () => {} },
    parts: {
      basic: { drills: () => {} },
      sayippu: () => {},
      parking: { levels: [], pick: () => {} },
      friends: () => {},
    },
    drive: () => {},
    openAll: () => {},
    vehicle: () => {},
    settings: () => {},
    back: () => {},
  });
} else if (screen === 'way') {
  showBoard(window.ui.hud.element.parentElement!, i18n, {
    levelId: 'town.10', chosen: 'right', signalled: true, pick: () => {},
    ways: [{ way: 'left', pass: 'a' }, { way: 'straight', pass: 'b' }, { way: 'right', pass: 'c' }],
  });
}

void document.fonts.ready.then(() => (document.body.dataset.ready = 'true'));
