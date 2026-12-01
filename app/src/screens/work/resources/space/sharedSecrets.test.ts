// A secret shared with a space, as its Resources tab reads it: the summary's secrets by name and keys (never a value),
// shared or only held by an agent here; a secret's levels in people's words; Share offered on a secret not shared
// here yet; and a share an agent made, named with its day.
import { describe, expect, it } from 'vitest';
import { removable, shareable } from './actions';
import { levelWords, sharedBy, thingKey, toSummary, type Thing } from './data';
import { sharedLine } from './KindPage';

const summary = toSummary({
    kinds: {
        agents: { count: 1, items: [{ id: 'agt_reporter', name: 'reporter', state: 'idle' }] },
        secrets: {
            count: 2,
            items: [
                { id: 'lnk_wh', ref: 'sec_wh', name: 'warehouse-db', keys: ['DATABASE_URL'], linked: true, members_level: 'agents', guests_level: 'none', level: 'agents', used_by: ['agt_reporter'] },
                { id: 'sec_pay', name: 'payroll', keys: ['PAYROLL_TOKEN'], used_by: ['agt_reporter'] },
            ],
        },
    },
});

const row = (t: Partial<Thing> & Pick<Thing, 'ref'>): Thing => ({ key: thingKey('secrets', t.ref), kind: 'secrets', name: t.ref, link: null, usedBy: [], ...t });

describe('a secret shared with a space', () => {
    it('reads the summary’s secrets by name and keys, shared or held by an agent here', () => {
        expect(summary.items.secrets.map((s) => [s.ref, s.name, s.keys, s.linked, s.membersLevel, s.usedBy])).toEqual([
            ['sec_wh', 'warehouse-db', ['DATABASE_URL'], true, 'agents', ['agt_reporter']],
            ['sec_pay', 'payroll', ['PAYROLL_TOKEN'], false, null, ['agt_reporter']],
        ]);
    });

    it('names its levels as people read them', () => {
        expect(['none', 'agents'].map((l) => levelWords('secret', l))).toEqual(['None', 'Its agents can hold it']);
    });

    it('offers Share on one not shared here, and Remove from this space on one that is', () => {
        const held = row({ ref: 'sec_pay' });
        expect(shareable(held)).toBe(true);
        const linked = { ...held, link: { id: 'lnk_pay', kind: 'secret' as const, ref: 'sec_pay', name: 'payroll', membersLevel: 'agents', guestsLevel: 'none', levels: ['none', 'agents'], addedBy: null, addedAt: null, raw: {} } };
        expect(shareable(linked)).toBe(false);
        expect(removable(linked)).toBe(true);
    });
});

describe('a share an agent made', () => {
    const link = (addedBy: { type: string; id: string | null; name: string | null } | null) => ({
        id: 'lnk_wh', kind: 'secret' as const, ref: 'sec_wh', name: 'warehouse-db', membersLevel: 'agents', guestsLevel: 'none',
        levels: ['none', 'agents'], addedBy, addedAt: '2026-12-02T10:00:00Z', raw: {},
    });

    it('names the agent and the day, wherever its row reads', () => {
        const byNoClick = link({ type: 'agent', id: 'agt_noclick', name: 'NoClick' });
        expect(sharedBy(byNoClick)).toBe('NoClick · 2 Dec');
        expect(sharedLine({ key: thingKey('secrets', 'sec_wh'), kind: 'secrets', ref: 'sec_wh', name: 'warehouse-db', usedBy: [], link: byNoClick })).toBe(
            'Shared with everyone here · its agents can hold it · shared by NoClick · 2 Dec'
        );
    });

    it('says nothing more of a person’s own share', () => {
        expect(sharedBy(link({ type: 'account', id: null, name: 'owner' }))).toBeNull();
        expect(sharedBy(link(null))).toBeNull();
    });
});
