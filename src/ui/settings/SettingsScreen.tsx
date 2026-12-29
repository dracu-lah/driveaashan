/** Settings. Every change takes effect at once. */
import ammavan from '../../../content/voicepacks/ammavan.json';
import commentator from '../../../content/voicepacks/commentator.json';
import conductor from '../../../content/voicepacks/conductor.json';
import { createSignal, flush, For, Show } from 'solid-js';
import { LANGS, LANGUAGE_NAMES, type I18n, type Lang } from '../../app/i18n.ts';
import type { Settings } from '../../app/save.ts';
import type { TextKey } from '../../sim/types.ts';
import { ControllersRow } from '../controllers/ControllersRow.tsx';
import { Button } from '../parts/Button.tsx';
import { RadioGroup } from '../parts/RadioGroup.tsx';
import { Screen } from '../parts/Screen.tsx';
import { Toggle } from '../parts/Toggle.tsx';
import { coachSetting } from '../gearCoach/model.ts';
import { AboutScreen, type FileTopic } from './AboutScreen.tsx';
import { PrivacyScreen } from './PrivacyScreen.tsx';
import './settings.css';

/** Set by the build from the files in `public/audio/voice/`. */
declare const VOICE_RECORDED: boolean;

type AboutTopic = FileTopic | 'privacy';

export interface SettingsActions {
  back(): void;
  language(lang: Lang): void;
  change(patch: Partial<Settings>): void;
  erase(): void;
}

type Switch = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type Choice = 'gearbox' | 'steering' | 'pathHelp' | 'reducedMotion' | 'textSize' | 'scolding' | 'company' | 'screen';

const PACKS = { ammavan, conductor, commentator };

const TOPICS: readonly AboutTopic[] = ['limits', 'credits', 'map', 'licences', 'privacy'];

export function SettingsScreen(props: { i18n: I18n; settings: Settings; actions: SettingsActions }) {
  const [confirming, setConfirming] = createSignal(false);
  const [about, setAbout] = createSignal<AboutTopic | null>(null);
  let ask!: HTMLButtonElement;
  let keep!: HTMLButtonElement;
  let erase!: HTMLButtonElement;
  const t = (key: TextKey) => props.i18n.t(key);
  const sample = (pack: keyof typeof PACKS): string => PACKS[pack].lines.find((line) => line.event === 'nearMissGood' || line.event === 'cleanPass')?.[props.i18n.lang] ?? PACKS[pack].lines[0]![props.i18n.lang];

  const choice = <K extends Choice>(name: K, label: TextKey, options: [Settings[K], TextKey][]) => (
    <RadioGroup
      name={name}
      label={t(label)}
      options={options.map(([value, key]) => [value, t(key)])}
      value={props.settings[name]}
      onPick={(value) => props.actions.change({ [name]: value })}
    />
  );
  const toggle = (name: Switch, label: TextKey) => (
    <Toggle name={name} label={t(label)} checked={props.settings[name]} onToggle={(on) => props.actions.change({ [name]: on })} />
  );

  const volume = (name: 'vehicleVolume' | 'voiceVolume' | 'funnyVolume', of: TextKey) => (
    <label class="volume">
      <span>{t('settings.volume')}</span>
      <input
        type="range"
        name={name}
        aria-label={`${t(of)}: ${t('settings.volume')}`}
        min="0"
        max="1"
        step="0.1"
        value={String(props.settings[name])}
        onChange={(event) => props.actions.change({ [name]: Number(event.currentTarget.value) })}
      />
    </label>
  );

  return (
    <Screen
      name="settings"
      title={t('ui.settings')}
      onBack={() => props.actions.back()}
      actions={
        <Button primary onPress={() => props.actions.back()}>
          {t('settings.done')}
        </Button>
      }
    >
      <div class="list">
        <section>
          <h2>{t('settings.language')}</h2>
          <RadioGroup
            name="lang"
            options={LANGS.map((lang) => [lang, LANGUAGE_NAMES[lang]])}
            value={props.i18n.lang}
            onPick={(lang) => props.actions.language(lang as Lang)}
          />
          {choice('textSize', 'settings.text_size', [['normal', 'settings.text_normal'], ['large', 'settings.text_large']])}
        </section>
        <section>
          <h2>{t('settings.see')}</h2>
          {choice('reducedMotion', 'settings.reduced_motion', [
            ['auto', 'settings.follow_phone'],
            ['on', 'settings.on'],
            ['off', 'settings.off'],
          ])}
          {/* A computer's screen is not turned. */}
          <Show when={matchMedia('(pointer: coarse)').matches}>
            {choice('screen', 'settings.screen', [['sideways', 'settings.sideways'], ['held', 'settings.as_held']])}
          </Show>
          {toggle('strongContrast', 'settings.contrast')}
          {toggle('brightNight', 'settings.bright_night')}
          {toggle('soundPictures', 'settings.sound_pictures')}
          <Show when={'vibrate' in navigator}>{toggle('vibration', 'settings.vibration')}</Show>
        </section>
        <section>
          <h2>{t('settings.driving')}</h2>
          {choice('gearbox', 'settings.gears', [['auto', 'settings.auto'], ['manual', 'settings.manual']])}
          <RadioGroup
            name="gearCoach"
            label={t('gearCoach.setting')}
            options={[['learning', t('gearCoach.learning')], ['always', t('gearCoach.always')], ['off', t('settings.off')]]}
            value={coachSetting(props.settings)}
            onPick={(value) => props.actions.change({ gearCoach: value as Settings['gearCoach'] })}
          />
          {choice('pathHelp', 'settings.path_help', [['full', 'settings.full'], ['light', 'settings.light'], ['off', 'settings.off']])}
          {choice('steering', 'settings.steering', [['wheel', 'settings.steering_wheel'], ['slide', 'settings.steering_slide']])}
          {toggle('leftHanded', 'settings.left_handed')}
          <Show when={props.settings.vehicle !== 'car'}>{toggle('splitBrakes', 'settings.split_brakes')}</Show>
          {toggle('largerControls', 'settings.larger')}
          {toggle('biggerAndSlower', 'title.bigger_slower')}
          {toggle('mirrorStaysOpen', 'settings.mirror_stays')}
        </section>
        <ControllersRow i18n={props.i18n} />
        <section>
          <h2>{t('settings.sound')}</h2>
          {toggle('sound', 'settings.car_road')}
          {volume('vehicleVolume', 'settings.car_road')}
          {toggle('funnySounds', 'settings.funny_sounds')}
          {volume('funnyVolume', 'settings.funny_sounds')}
        </section>
        <section>
          <h2>{t('settings.instructor')}</h2>
          {choice('scolding', 'settings.strictness', [['gentle', 'settings.gentle'], ['normal', 'settings.normal'], ['full', 'settings.full_voice']])}
          {choice('company', 'company.setting', [
            ['none', 'company.none'],
            ['ammavan', 'company.ammavan'],
            ['conductor', 'company.conductor'],
            ['commentator', 'company.commentator'],
          ])}
          {/* Said at once: on the road they speak only now and then. */}
          <Show when={props.settings.company !== 'none'}>
            <p class="company-sample" role="status">{sample(props.settings.company as keyof typeof PACKS)}</p>
          </Show>
          <Show when={VOICE_RECORDED}>
            {toggle('voice', 'settings.voice')}
            {volume('voiceVolume', 'settings.voice')}
          </Show>
        </section>
        <section>
          <h2>{t('settings.picture')}</h2>
          <RadioGroup
            name="picture"
            options={[
              ['auto', t('settings.automatic_picture')],
              ['light', t('settings.lighter')],
            ]}
            value={props.settings.lighterGraphics ? 'light' : 'auto'}
            onPick={(value) => props.actions.change({ lighterGraphics: value === 'light' })}
          />
        </section>
        <section>
          <h2>{t('settings.progress')}</h2>
          <p>{t('save.on_phone')}</p>
          <div class="buttons">
            <Button
              ref={(element) => (ask = element)}
              onPress={() => {
                setConfirming(true);
                flush();
                keep.focus({ preventScroll: true });
                // Both answers, and above all the one that erases, in view.
                erase.scrollIntoView({ block: 'nearest' });
              }}
            >
              {t('save.erase')}
            </Button>
          </div>
          <Show when={confirming()}>
            <p role="alert">{t('save.erase_question')}</p>
          </Show>
          <div class="buttons">
            {/* The safe answer takes the focus. */}
            <Button
              hidden={!confirming()}
              ref={(element) => (keep = element)}
              onPress={() => {
                setConfirming(false);
                flush();
                ask.focus();
              }}
            >
              {t('save.keep')}
            </Button>
            <Button class="danger" ref={(element) => (erase = element)} hidden={!confirming()} onPress={() => props.actions.erase()}>
              {t('settings.erase_yes')}
            </Button>
          </div>
        </section>
        <section>
          <h2>{t('settings.about')}</h2>
          <div class="buttons">
            <For each={TOPICS}>
              {(topic) => <Button onPress={() => setAbout(topic)}>{t(`about.${topic}`)}</Button>}
            </For>
          </div>
          <Show when={about() === 'privacy'}>
            <PrivacyScreen i18n={props.i18n} onClose={() => setAbout(null)} />
          </Show>
          <Show when={about() !== 'privacy' && about()} keyed>
            {(topic) => <AboutScreen i18n={props.i18n} topic={topic as FileTopic} onClose={() => setAbout(null)} />}
          </Show>
        </section>
      </div>
    </Screen>
  );
}
