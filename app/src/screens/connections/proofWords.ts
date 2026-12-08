// What a provider said when asked about one account, in words: its own things as it sees them (your channels, your
// repositories), who it signs in as, or its refusal in its own words. A check that didn't go through says nothing
// about the account, and says so. Free of the DOM, so a native app tells the same story.
import { checkVerdict, type ConnectionCheck } from '@/lib/connectionCheck';

/** Asking the provider about an account: under way, its answer, or the asking itself failed (a rate limit, a dropped
 *  connection), which says nothing about the account. */
export type ConnectionProbe = { status: 'checking' } | { status: 'done'; result: ConnectionCheck } | { status: 'failed'; error: string };

/** How a proof reads at a glance: working, refused, or neither. */
export type ProofTone = 'ok' | 'bad' | 'quiet';

/** One of the account's own things, as its provider listed it. */
export interface ProofSample {
    label: string;
    value?: string | null;
}

/** A proof as it's said. */
export type ProofWords =
    /** Nothing can ask the provider on its own: each run checks it. */
    | { state: 'cannot'; text: string }
    | { state: 'checking'; text: string }
    | { state: 'failed'; tone: 'quiet'; title: string; text: string }
    /** Turned down: NoClick's hint where it has one, and the provider's own reply (`reply`, quoted as it came). Under
     *  a hint the reply is folded away under `replyLabel`; without one it's shown as it is. */
    | { state: 'rejected'; tone: 'bad'; title: string; hint: string | null; reply: string | null; replyLabel: string }
    | { state: 'unverified'; tone: 'quiet'; title: string; text: string }
    /** Working: the account's own things where the provider listed some (`samples`, then `more` it didn't show), who
     *  it signs in as, or a line saying what the answer proves. */
    | { state: 'working'; tone: 'ok'; title: string; samples: ProofSample[]; samplesLabel: string; more: number; signedInAs: string | null; text: string | null };

/** What `provider` said when asked about the account. `canCheck` is false where NoClick can't ask it on its own. */
export function proofWords(provider: string, probe: ConnectionProbe | undefined, canCheck: boolean): ProofWords {
    if (!canCheck) return { state: 'cannot', text: `NoClick can’t ask ${provider} about this account on its own. Each run that uses it checks it.` };
    if (!probe || probe.status === 'checking') return { state: 'checking', text: `Asking ${provider}…` };
    if (probe.status === 'failed') {
        return {
            state: 'failed',
            tone: 'quiet',
            title: 'Couldn’t check just now',
            text: 'The check itself didn’t go through, so this says nothing about the account. Try again in a minute.',
        };
    }
    const result = probe.result;
    const verdict = checkVerdict(result);
    if (verdict === 'rejected') {
        return { state: 'rejected', tone: 'bad', title: `${provider} turned it down`, hint: result.hint || null, reply: result.error || null, replyLabel: `${provider}’s reply` };
    }
    if (verdict === 'unverified') {
        return {
            state: 'unverified',
            tone: 'quiet',
            title: 'No clear answer',
            text: `${provider} didn’t confirm or refuse it just now. Automations still use it, and the next run will tell.`,
        };
    }
    const samples = result.samples ?? [];
    const signedInAs = result.account_label || null;
    return {
        state: 'working',
        tone: 'ok',
        title: 'Working',
        samples,
        samplesLabel: `Your ${result.noun ?? 'items'}, as ${provider} sees them`,
        more: result.total && result.total > samples.length ? result.total - samples.length : 0,
        signedInAs,
        text: samples.length
            ? null
            : result.proves === 'reachability'
              ? `${provider} accepted it. It has nothing account-specific to show.`
              : signedInAs
                ? `Signed in as ${signedInAs}.`
                : `${provider} answered.`,
    };
}

/** Whether the provider turned the account down when last asked: as definitive as a revocation. */
export function probeRejected(probe: ConnectionProbe | undefined): boolean {
    return probe?.status === 'done' && checkVerdict(probe.result) === 'rejected';
}
