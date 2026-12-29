import type { PageContext } from './context.ts';
import { Clip } from './Clip.tsx';
import { Hero } from './Hero.tsx';
import { Shot } from './Shot.tsx';
import { Vehicles } from './Vehicles.tsx';
import { Ways } from './Ways.tsx';
import { link, play } from './links.ts';
import './home.css';

export function Home(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <>
      <Hero site={props.site} />
      <section class="band split">
        <div>
          <h2>{t('home.do_h')}</h2>
          <p>{t('home.do_p')}</p>
        </div>
        <Clip site={props.site} name="bend" alt="home.video_alt" caption="home.video_caption" />
      </section>
      <section class="band split flip dark">
        <div>
          <h2>{t('home.hill_h')}</h2>
          <p>{t('home.hill_p')}</p>
          <p>
            <a class="more" href={`${play(props.site)}?drill`}>
              {t('home.hill_open')}
            </a>
          </p>
        </div>
        <Clip site={props.site} name="hill" alt="home.hill_alt" caption="home.hill_caption" />
      </section>
      <section class="band split">
        <div>
          <h2>{t('home.town_h')}</h2>
          <p>{t('home.town_p')}</p>
        </div>
        <Clip site={props.site} name="town" alt="home.town_alt" caption="home.town_caption" />
      </section>
      <Ways site={props.site} />
      <section class="band split">
        <div>
          <h2>{t('home.card_h')}</h2>
          <p>{t('home.card_p')}</p>
          <p class="note">{t('home.real_car')}</p>
        </div>
        <Shot site={props.site} name="mistake" height={1400} alt={t('home.card_alt')} />
      </section>
      <section class="band split flip dark">
        <div>
          <h2>{t('home.seat_h')}</h2>
          <p>{t('home.seat_p')}</p>
        </div>
        <Shot site={props.site} name="driver" height={1240} alt={t('home.seat_alt')} />
      </section>
      <section class="band prose">
        <h2>{t('home.offline_h')}</h2>
        <p>{t('home.offline_p')}</p>
      </section>
      <Vehicles site={props.site} />
      <section class="band prose">
        <h2>{t('home.cannot_h')}</h2>
        <p>{t('home.cannot_p')}</p>
        <p class="note">{t('home.made_up')}</p>
        <p class="note">{t('home.phone')}</p>
      </section>
      <section class="band prose">
        <h2>{t('home.before_h')}</h2>
        <p>{t('home.before_p')}</p>
        <p>
          <a class="more" href={link(props.site, 'before')}>
            {t('home.before_link')}
          </a>
        </p>
        <p>{t('home.guides_p')}</p>
        <p>
          <a class="more" href={link(props.site, 'guides')}>
            {t('nav.guides')}
          </a>
        </p>
        <h2>{t('home.free_h')}</h2>
        <p>{t('home.free_p')}</p>
        <a class="more" href={link(props.site, 'credits')}>
          {t('nav.credits')}
        </a>
      </section>
    </>
  );
}
