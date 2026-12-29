/** What the site says can be driven. The free rides come from the game itself. */
import type { I18n } from '../src/app/i18n.ts';
import { RIDES } from '../src/ui/hud/controls.ts';

export const DRIVABLE = ['car', ...RIDES] as const;

/** Being built. A name leaves this list by itself once the game can ride it. */
export const COMING = ['bus', 'lorry'].filter((id) => !(DRIVABLE as readonly string[]).includes(id));

export const vehicleNames = (i18n: I18n, ids: readonly string[]): string => ids.map((id) => i18n.t(`home.${id}`)).join(', ');
