// A listener opened in its row: where it runs, where it last moved from, how it last ran or woke its agent, why it isn't
// listening when it says so, and the last lines it printed, whatever its state (its error, where it stopped).
import type { ReactNode } from 'react';
import type { ListenerStatus } from 'noclick';
import { agoText } from '../agents/states';
import { whereWords } from './model';

export function ListenerFacts({ status, notLive, now = Date.now() }: { status: ListenerStatus; notLive: boolean; now?: number }) {
    const ago = (d: Date) => agoText(now - d.getTime());
    const run = status.lastRun;
    const rows: [string, ReactNode][] = [
        ['Runs', whereWords(status)],
        ...(status.moved?.at ? [['Moved', `From ${status.moved.fromMachine ?? 'another machine'} ${ago(status.moved.at)}: ${status.moved.why ?? 'it moved'}`] as [string, ReactNode]] : []),
        ['Woke it', status.lastWokeAt ? ago(status.lastWokeAt) : 'Not yet'],
        ...(run?.at
            ? [
                  [
                      'Last run',
                      `${ago(run.at)}: ${run.exitCode === 0 ? 'it finished' : run.exitCode === null ? 'it didn’t finish' : `it exited ${run.exitCode}`}${run.durationS !== null ? ` in ${run.durationS} s` : ''}, waking it ${run.woke === 1 ? 'once' : `${run.woke} times`}`,
                  ] as [string, ReactNode],
              ]
            : []),
        ...(status.restarts > 0 ? [['Restarts', String(status.restarts)] as [string, ReactNode]] : []),
        // What isn't live says why above it; a live one that reconnects or starts says it here.
        ...(!notLive && status.reason ? [['Now', status.reason] as [string, ReactNode]] : []),
    ];
    return (
        <div className="flex flex-col gap-2.5" data-testid="listener-facts">
            <dl className="space-y-1.5">
                {rows.map(([k, v]) => (
                    <div key={k} className="flex gap-3 text-[12.5px] leading-snug">
                        <dt className="w-[68px] shrink-0 text-muted-foreground">{k}</dt>
                        <dd className="min-w-0 flex-1 text-foreground/85">{v}</dd>
                    </div>
                ))}
            </dl>
            {status.lines?.length ? (
                <div>
                    <p className="mb-1 text-[12px] text-muted-foreground">Its last lines</p>
                    <pre data-testid="listener-lines" className="whitespace-pre-wrap break-words rounded-[14px] bg-foreground/[0.05] px-3 py-2 font-mono text-[12px] leading-relaxed text-foreground/80 scrollbar-subtle">
                        {status.lines.join('\n')}
                    </pre>
                </div>
            ) : null}
        </div>
    );
}
