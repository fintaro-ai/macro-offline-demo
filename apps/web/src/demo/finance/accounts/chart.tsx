import ChartIcon from '@phosphor/chart-line-up.svg';
import { Card } from '@ui';
import { createMemo, createSignal, For } from 'solid-js';
import { type Entry, euro, forecast } from './ledger';

export function day(date: string) {
  return date.slice(8, 10) + '.' + date.slice(5, 7) + '.';
}

export function Projection(props: {
  balance: number;
  entries: Entry[];
  delay: number;
  change: (n: number) => void;
}) {
  const [focus, setFocus] = createSignal(0);
  const points = createMemo(() =>
    forecast(props.balance, props.entries, props.delay)
  );
  const current = () => points()[focus()];
  const bounds = createMemo(() => {
    const all = points().flatMap((p) => [p.scenario, p.normal]);
    const low = Math.min(...all);
    const high = Math.max(...all);
    const unit = Math.max(100000, Math.ceil((high - low) / 400000) * 100000);
    const start = Math.floor(low / 100000) * 100000;
    return { start, unit: Math.ceil((high - start) / 400000) * 100000 || unit };
  });
  const x = (i: number) => i * 50 + 6;
  const y = (n: number) =>
    156 - (144 * (n - bounds().start)) / (4 * bounds().unit);
  const line = (key: 'scenario' | 'normal') =>
    points()
      .map((p, i) => x(i) + ',' + y(p[key]))
      .join(' ');
  return (
    <Card class="ff-projection">
      <section class="ff-block ff-plan">
        <div class="ff-line">
          <Card.Title class="ff-title">
            <ChartIcon />
            Liquidität · 13 Wochen
          </Card.Title>
          <span class="ff-sub">Stand am {day(current().date)}</span>
        </div>
        <div class="ff-legend">
          <span>
            Plan <strong>{euro(current().normal)}</strong>
          </span>
          <span>
            Szenario <strong>{euro(current().scenario)}</strong>
          </span>
        </div>
        <div class="ff-plot">
          <div class="ff-scale">
            <For each={[4, 3, 2, 1, 0]}>
              {(n) => (
                <span>
                  {(
                    (bounds().start + n * bounds().unit) /
                    100000
                  ).toLocaleString('de-AT')}{' '}
                  T€
                </span>
              )}
            </For>
          </div>
          <div class="ff-graph">
            <svg
              viewBox="0 0 612 168"
              preserveAspectRatio="none"
              role="img"
              aria-label="Kontostand pro Woche im Plan und bei verzögerter Zahlung"
            >
              <For each={[12, 48, 84, 120, 156]}>
                {(pos) => (
                  <line
                    x1="0"
                    x2="612"
                    y1={pos}
                    y2={pos}
                    stroke="currentColor"
                    opacity=".11"
                  />
                )}
              </For>
              <polygon
                points={'6,156 ' + line('normal') + ' 606,156'}
                fill="currentColor"
                opacity=".055"
              />
              <polyline
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linejoin="round"
                points={line('normal')}
              />
              <polyline
                fill="none"
                stroke="var(--ff-secondary)"
                stroke-width="2.4"
                stroke-dasharray="6 5"
                stroke-linejoin="round"
                points={line('scenario')}
              />
              <line
                x1={x(focus())}
                x2={x(focus())}
                y1="8"
                y2="157"
                stroke="currentColor"
                opacity=".25"
              />
              <circle
                cx={x(focus())}
                cy={y(current().normal)}
                r="4.3"
                fill="currentColor"
              />
              <circle
                cx={x(focus())}
                cy={y(current().scenario)}
                r="4"
                fill="var(--ff-secondary)"
              />
            </svg>
            <input
              aria-label="Prognosewoche"
              type="range"
              min="0"
              max="12"
              value={focus()}
              onInput={(e) => setFocus(e.currentTarget.valueAsNumber)}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse')
                  setFocus(
                    Math.max(
                      0,
                      Math.min(
                        12,
                        Math.round(
                          (12 * e.offsetX) / e.currentTarget.clientWidth
                        )
                      )
                    )
                  );
              }}
            />
            <div class="ff-dates">
              <For each={[0, 3, 6, 9, 12]}>
                {(i) => <span>{day(points()[i].date)}</span>}
              </For>
            </div>
          </div>
        </div>
        <label class="ff-line ff-delay">
          <span>12.000 € später erhalten</span>
          <input
            type="range"
            min="0"
            max="8"
            step="1"
            value={props.delay}
            aria-label="Zahlung um Wochen verschieben"
            onInput={(e) => {
              props.change(e.currentTarget.valueAsNumber);
              setFocus(0);
            }}
          />
          <strong>
            {props.delay === 0 ? 'Pünktlich' : '+' + props.delay + ' Wo.'}
          </strong>
        </label>
        <details>
          <summary>Wochenwerte und Annahmen</summary>
          <p class="ff-sub">
            Wöchentlich 1.800 € Wartung und 1.200 € Kosten. Am 1. fallen 2.700 €
            Miete an, am 28. 16.400 € Gehälter. Überfällige Forderungen bleiben
            außen vor.
          </p>
          <table>
            <thead>
              <tr>
                <th>Woche</th>
                <th>Plan</th>
                <th>Szenario</th>
              </tr>
            </thead>
            <tbody>
              <For each={points()}>
                {(p) => (
                  <tr>
                    <td>{day(p.date)}</td>
                    <td>{euro(p.normal)}</td>
                    <td>{euro(p.scenario)}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </details>
      </section>
    </Card>
  );
}
