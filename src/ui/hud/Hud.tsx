import { createEffect, For, Show } from 'solid-js';
import { lorry } from '../../sim/vehicle/data/lorry.ts';
import './hud.css';
import './layouts.css';
import { AsideLine } from '../parts/AsideLine.tsx';
import { Button } from '../parts/Button.tsx';
import { SoundPictures } from '../soundPictures/SoundPictures.tsx';
import { Control } from './Control.tsx';
import type { ControlId } from './controls.ts';
import { GearKnob } from './GearKnob.tsx';
import { AirGauge } from './heavy/AirGauge.tsx';
import { HeavyWords } from './heavy/HeavyWords.tsx';
import { isHeavyRide } from './controls.ts';
import { Hint } from './Hint.tsx';
import type { HudModel } from './index.ts';
import { MirrorFrames } from './MirrorFrames.tsx';
import { type Group, SPECS } from './specs.ts';
import { SteerPad } from './SteerPad.tsx';
import { TipGauge } from './threeWheeler/TipGauge.tsx';

export function Hud(props: { model: HudModel }) {
  let offer!: HTMLButtonElement;
  createEffect(
    () => props.model.offer(),
    (value) => {
      if (value) offer.focus({ preventScroll: true });
    },
  );

  const extras = (id: ControlId) => {
    if (id === 'steer') {
      return (
        <SteerPad
          wheel={props.model.wheel()}
          bars={props.model.bars}
          word={props.model.t(props.model.wheel() ? 'hud.turn_here' : 'hud.slide_here')}
          nubRef={(element) => (props.model.refs.nub = element)}
          wheelRef={(element) => (props.model.refs.wheel = element)}
        />
      );
    }
    // The word says which beam is on.
    if (id === 'beam') return <span class="word">{props.model.t(props.model.beam() === 'high' ? 'hud.beam_high' : 'hud.beam_dip')}</span>;
    if (id === 'clutch') return <small>{props.model.t('hud.clutch_up')}</small>;
    if (id === 'holdSpeed' || id === 'door') return <HeavyWords id={id} model={props.model} />;
    if (id !== 'gear') return undefined;
    // Beside a knob that already shows the gear, a letter here reads as the car being in it.
    if (props.model.controls.includes('gearKnob')) return <span class="word">{props.model.t('hud.reverse')}</span>;
    return (
      <>
        {/* Both letters, so that it is plain a tap changes to the other. */}
        <Show when={!(Number(props.model.gear()) > 0)} fallback={<span class="gear-letter" textContent={props.model.gear()} />}>
          <span class="gear-pair">
            <For each={['D', 'R']}>{(letter) => <span class="gear-letter" data-on={props.model.gear() === letter}>{letter}</span>}</For>
          </span>
        </Show>
        <span class="word">{props.model.t('hud.gear')}</span>
      </>
    );
  };
  const fill = (id: ControlId) => {
    const tread = id === 'accelerator' || id === 'brake' || id === 'rearBrake' || id === 'frontBrake';
    const keep = (element: HTMLElement) => (props.model.refs[id === 'clutch' ? 'clutchFill' : 'fill'] = element);
    return (
      <>
        {id === 'accelerator' || id === 'clutch' ? <span class="fill" aria-hidden="true" ref={keep} /> : undefined}
        {tread ? <span class="tread" aria-hidden="true" /> : undefined}
      </>
    );
  };
  const controls = (group: Group) => (
    <For each={props.model.controls.filter((id) => SPECS[id].group === group)}>
      {(id) => (
        <Control
          id={id}
          model={props.model}
          before={fill(id)}
        >
          {extras(id)}
        </Control>
      )}
    </For>
  );
  const box = (group: Group) => <div class={`hud-${group}`}>{controls(group)}</div>;
  const top = (group: Group) => (props.model.controls.some((id) => SPECS[id].group === group) ? box(group) : undefined);

  return (
    <div
      class="hud"
      data-hand={props.model.hand()}
      data-larger={props.model.larger()}
      data-big-mirrors={props.model.bigMirrors()}
      data-split={props.model.split()}
      data-ride={props.model.ride}
      data-steering={props.model.wheel() ? 'wheel' : 'slide'}
      data-road-mirror={props.model.roadMirror()}
      data-open-leftMirror={props.model.open('leftMirror')}
      data-open-insideMirror={props.model.open('insideMirror')}
      data-open-rightMirror={props.model.open('rightMirror')}
      data-open-roadMirror={props.model.open('roadMirror')}
      ref={(element) => (props.model.refs.root = element)}
    >
      <MirrorFrames model={props.model} />
      {/* Later groups sit on top: the steering area must not swallow the buttons over it. */}
      {box('steer')}
      <div class="hud-middle">
        <div class="hud-buttons">{controls('middle')}</div>
        <div class="hud-speed">
          <strong ref={(element) => (props.model.refs.speed = element)} />
          <span class="unit">{props.model.t('hud.kmh')}</span>
          <Show when={props.model.ride === 'auto'}>
            <TipGauge model={props.model} />
          </Show>
          <Show when={isHeavyRide(props.model.ride)}>
            <AirGauge model={props.model} />
          </Show>
          {/* Height boards are read against this, and the line about one is soon gone. */}
          <Show when={props.model.ride === 'lorry'}>
            <span class="own-height">{props.model.t('hud.lorry_height', { m: lorry.height.toFixed(1) })}</span>
          </Show>
        </div>
      </div>
      {box('side-left')}
      {box('side-right')}
      {box('pedals')}
      {box('horn')}
      {box('pause')}
      {top('clutch')}
      <Show when={props.model.controls.includes('gearKnob')}>
        <div class="hud-knob">
          <GearKnob model={props.model} />
        </div>
      </Show>
      {top('top')}
      <SoundPictures chips={props.model.chips()} />
      {/* The line and its button share one column, so neither covers the other. */}
      <div class="hud-say">
        <Hint model={props.model} />
        <Show when={props.model.aside()}>{(aside) => <AsideLine t={props.model.t} aside={JSON.parse(aside())} />}</Show>
        <Button primary class="hud-offer" hidden={!props.model.offer()} ref={(element) => (offer = element)} onPress={() => props.model.takeOffer()}>
          {props.model.offer() ? props.model.t(props.model.offer() === 'carryOn' ? 'hud.carry_on' : 'hud.show_me') : ''}
        </Button>
      </div>
      <div class="hud-own" data-shown={props.model.onYourOwn()}>
        <span class="word">{props.model.t('hud.on_your_own')}</span>
      </div>
      <div class="hud-countdown" role="timer" textContent={props.model.countdown()} />
    </div>
  );
}
