// Settings → Plan and billing's monthly spending cap: what the account spent this period against it, and the way to
// set, raise, lower or remove it. Reaching it stops new work that costs money until the period resets. Whoever draws it
// hands in the cap as it read it and how a change is saved (`SpendCapControl`). One of the account's keys only lowers
// it, or sets one where there's none (`lowerOnly`): raising or removing it is the owner's, on NoClick
// (screens/console/ownerOnly.ts, `accountCap`).
import { useState, type FormEvent, type ReactNode } from 'react';
import { ExternalLink, Gauge, Loader2 } from 'lucide-react';
import { BUTTON_GHOST, BUTTON_PRIMARY, BUTTON_SECONDARY } from '@/ui/buttons';
import { FIELD, FIELD_LABEL, QUIET_LINK } from '@/ui/fields';
import { ShellDialog } from '@/ui/ShellDialog';
import { cn } from '@/ui/utils';
import { SettingsRow } from './parts';
import { capAction, capConsequence, capFootnote, capShare, capSummary, judgeCapDraft, type LowerOnly, type SpendCapControl, type SpendCapState } from './spendCapRules';

// Hosts read these from here too.
export { checkCap, type SpendCapControl, type SpendCapState } from './spendCapRules';

function Meter({ state }: { state: SpendCapState }) {
    return (
        <div
            role="meter"
            aria-label="Spent this period"
            aria-valuemin={0}
            aria-valuemax={state.capUsd ?? 0}
            aria-valuenow={Math.min(state.spentUsd, state.capUsd ?? 0)}
            className="mt-2.5 h-1.5 w-full max-w-[320px] overflow-hidden rounded-full bg-foreground/[0.08]"
        >
            <div
                className={cn('h-full rounded-full transition-[width] duration-500', state.reached ? 'bg-red-600 dark:bg-red-400' : 'bg-foreground/70')}
                style={{ width: `${capShare(state) * 100}%` }}
            />
        </div>
    );
}

function Description({ state }: { state: SpendCapState }) {
    const said = capSummary(state);
    return (
        <>
            <span className={said.warning ? 'text-red-600 dark:text-red-400' : undefined}>{said.text}</span>
            {said.meter && <Meter state={state} />}
        </>
    );
}

/** NoClick's own page, for what this reader can't do here. */
function OnNoClick({ href, className, children }: { href: string; className: string; children: ReactNode }) {
    return (
        <a href={href} target="_blank" rel="noreferrer" className={className}>
            {children}
            <ExternalLink aria-hidden className="h-3.5 w-3.5" />
        </a>
    );
}

export function SpendCapRow({ cap, lowerOnly = null }: { cap: SpendCapControl; lowerOnly?: LowerOnly | null }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const s = cap.state;

    const label = 'Monthly spending cap';
    if (!s) {
        return (
            <SettingsRow
                label={label}
                description={
                    cap.loadError ? (
                        <span role="alert">
                            {cap.loadError}{' '}
                            <button type="button" className={QUIET_LINK} onClick={() => void cap.refresh()}>
                                Try again
                            </button>
                        </span>
                    ) : (
                        <span aria-label="Loading the spending cap" className="inline-block h-3.5 w-48 animate-pulse rounded bg-foreground/[0.06] align-middle" />
                    )
                }
            />
        );
    }

    const open = () => {
        setDraft(s.capUsd !== null ? String(s.capUsd) : '');
        cap.setError(null);
        setEditing(true);
    };
    const judged = judgeCapDraft(s, draft, lowerOnly !== null);
    const { checked } = judged;
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!judged.canSave || 'error' in checked) return;
        if (await cap.save(checked.capUsd)) setEditing(false);
    };
    const remove = async () => {
        if (await cap.save(null)) setEditing(false);
    };

    const action = capAction(s, lowerOnly);
    let control: ReactNode = null;
    if (action?.kind === 'raise_on_noclick') {
        control = (
            <OnNoClick href={action.href} className={BUTTON_PRIMARY}>
                {action.label}
            </OnNoClick>
        );
    } else if (action) {
        control = (
            <button type="button" onClick={open} className={action.primary ? BUTTON_PRIMARY : BUTTON_SECONDARY}>
                {action.label}
            </button>
        );
    }

    return (
        <div data-testid="spend-cap-section">
            <SettingsRow label={label} description={<Description state={s} />} control={control} />
            <ShellDialog
                open={editing}
                onOpenChange={(next) => !cap.saving && setEditing(next)}
                title={label}
                mark={<Gauge className="h-5 w-5" strokeWidth={1.75} />}
                description={capConsequence(lowerOnly !== null)}
                onSubmit={submit}
                footer={
                    <>
                        {s.capUsd !== null && !lowerOnly && (
                            <button type="button" onClick={() => void remove()} disabled={cap.saving} className={cn(BUTTON_GHOST, 'sm:mr-auto')}>
                                Remove cap
                            </button>
                        )}
                        <button type="button" onClick={() => setEditing(false)} disabled={cap.saving} className={BUTTON_GHOST}>
                            Cancel
                        </button>
                        <button type="submit" disabled={!judged.canSave || cap.saving} className={BUTTON_PRIMARY}>
                            {cap.saving && <Loader2 className="h-4 w-4 animate-spin" />}
                            Save
                        </button>
                    </>
                }
            >
                <div className="space-y-3 pt-2">
                    <div>
                        <label htmlFor="spend-cap-usd" className={FIELD_LABEL}>
                            Cap each period
                        </label>
                        <div className="relative max-w-[220px]">
                            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-muted-foreground">$</span>
                            <input
                                id="spend-cap-usd"
                                inputMode="numeric"
                                value={draft}
                                disabled={cap.saving}
                                placeholder="100"
                                onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
                                className={cn(FIELD, 'pl-7 tabular-nums')}
                            />
                        </div>
                    </div>
                    {judged.note?.tone === 'alert' ? (
                        <p className="text-[12.5px] text-red-600 dark:text-red-400" role="alert">
                            {judged.note.text}
                        </p>
                    ) : judged.note ? (
                        <p className="text-[12.5px] leading-relaxed text-foreground/85" role="status">
                            {judged.note.text}
                        </p>
                    ) : null}
                    <p className="text-[12.5px] leading-relaxed text-muted-foreground">{capFootnote(s)}</p>
                    {lowerOnly && s.capUsd !== null && (
                        <OnNoClick href={lowerOnly.raiseAt} className={cn(QUIET_LINK, 'inline-flex items-center gap-1 text-[12.5px]')}>
                            Raise or remove it on NoClick
                        </OnNoClick>
                    )}
                    {cap.error && (
                        <p className="text-[13px] text-red-600 dark:text-red-400" role="alert">
                            {cap.error}
                        </p>
                    )}
                </div>
            </ShellDialog>
        </div>
    );
}
