import { createSignal, For, Show } from 'solid-js';
import type { I18n } from '../../../app/i18n.ts';
import { LONG_COUNT, REAL_PASS, type LongScore } from '../../../app/longRound.ts';
import { OPTION_KEYS, type Question } from '../../../friends/questions.ts';
import '../../parts/mark.css';
import { Toggle } from '../../parts/Toggle.tsx';

const TAGS = { law: 'tag.law', advice: 'tag.advice', sign: 'friends.sign', game: 'friends.game' } as const;
/** Not Indian law, and said so. */
const FOREIGN = 'Highway Code (UK)';
/** Sources whose names in the data would mean nothing to a player. */
const PLAIN_SOURCES: Record<string, string> = {
  'src/sim/sight.ts': 'long.srcGame',
  'private plan 08 instructor notes': 'long.srcInstructor',
};

interface LongEndProps {
  i18n: I18n;
  score: LongScore;
  count: number;
  picture(question: Question): string | null;
}

/** How many right, by topic, and every wrong one with its answer, reason and source. */
export function LongEnd(props: LongEndProps) {
  const t = (key: string, params?: Record<string, string | number>) => props.i18n.t(key, params);
  // Where each answer comes from is asked for, not read out with it.
  const [sources, setSources] = createSignal(false);
  const words = (question: Question, part: string) => t(`quiz.${question.n}.${part}`);
  const source = (question: Question) => {
    const line = props.i18n.line(`quiz.${question.n}.why`);
    if (!line?.source) return t('long.srcNone');
    const plain = PLAIN_SOURCES[line.source];
    const name = plain ? t(plain) : [line.source, line.page && t('long.page', { page: line.page }), line.clause].filter(Boolean).join(', ');
    return t(line.source === FOREIGN ? 'long.srcForeign' : 'long.source', { source: name });
  };
  return (
    <div class="quiz-end">
      <div class="quiz-total">
        <h2 role="status">{t('long.score', { right: props.score.right, all: props.count })}</h2>
        <p>{t('long.real', { all: LONG_COUNT, pass: REAL_PASS })}</p>
        <Show when={sources()}>
          <p class="quiz-note">{t('long.realSource')}</p>
        </Show>
      </div>
      <h3>{t('long.byTopic')}</h3>
      <ul class="quiz-recap long-topics">
        <For each={props.score.topics}>
          {(row) => (
            <li>
              <span>{t(`long.topic.${row.topic}`)}</span>
              <b>{t('friends.alone', { right: row.right, all: row.of })}</b>
            </li>
          )}
        </For>
      </ul>
      <Show when={props.score.wrong.length} fallback={<p class="quiz-clean">{t('friends.clean')}</p>}>
        <h3>{t('friends.recap')}</h3>
        <Toggle name="long-sources" label={t('long.sources')} checked={sources()} onToggle={setSources} />
        <ul class="quiz-recap long-wrong">
          <For each={props.score.wrong}>
            {({ question, pick }) => (
              // Focusable, so keys and a controller can scroll the list.
              <li>
                <button type="button" class="long-miss">
                  <Show when={props.picture(question)}>
                    {(src) => <img class="long-picture" src={src()} alt={t('friends.picture')} />}
                  </Show>
                  <b>{words(question, 'q')}</b>
                  <span class="long-yours">{pick === null ? t('long.noAnswer') : t('long.yours', { text: words(question, OPTION_KEYS[pick]) })}</span>
                  <span class="long-answer">{t('long.answer', { text: words(question, OPTION_KEYS[question.answer]) })}</span>
                  <span>
                    {words(question, 'why')} <span class={`mark ${question.basis}`}>{t(TAGS[question.basis])}</span>
                  </span>
                  <Show when={sources()}>
                    <span class="quiz-note long-source">{source(question)}</span>
                  </Show>
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
