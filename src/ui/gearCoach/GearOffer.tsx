import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';

export type GearChoice = 'show' | 'clutch' | 'notNow';

/** Asked once, after level 1.1. */
export function GearOffer(props: { i18n: I18n; onPick(choice: GearChoice): void }) {
  return (
    <Screen
      name="gearOffer"
      title={props.i18n.t('gearCoach.offer.title')}
      onBack={() => props.onPick('notNow')}
      actions={
        <>
          <Button onPress={() => props.onPick('notNow')}>{props.i18n.t('gearCoach.offer.notNow')}</Button>
          <Button onPress={() => props.onPick('clutch')}>{props.i18n.t('gearCoach.offer.clutch')}</Button>
          <Button primary onPress={() => props.onPick('show')}>
            {props.i18n.t('gearCoach.offer.show')}
          </Button>
        </>
      }
    >
      <p>{props.i18n.t('gearCoach.offer.body')}</p>
    </Screen>
  );
}
