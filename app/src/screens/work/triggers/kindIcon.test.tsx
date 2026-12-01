// @vitest-environment happy-dom
// A trigger of a kind this page doesn't know (the API added one after the page was built) still draws its row's mark:
// an undefined component there crashed the whole page.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createWorkLive } from '@/sdk/live';
import { WorkProviders } from '../agents/fixtures/providers';
import { fakeWork } from '../agents/fixtures/workAgents';
import { KindIcon } from './data';
import type { TriggerKind } from './model';

afterEach(cleanup);

describe('a trigger kind the page doesn’t know', () => {
    it('draws the event mark instead of crashing', () => {
        const fake = fakeWork();
        const { container } = render(
            <WorkProviders client={fake.client} live={createWorkLive()}>
                <KindIcon kind={'someday' as TriggerKind} />
            </WorkProviders>
        );
        expect(container.querySelector('svg')).toBeTruthy();
    });
});
