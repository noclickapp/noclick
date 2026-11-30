// The listeners a machine runs or is pinned to (`GET /v1/listeners?machine_id=`), read again on the frames that say
// one moved: its machine's (a listener placed on it or moved off it) and its listeners' own triggers' (how each runs,
// when it woke its agent). Never on a timer.
import { useContext, useEffect, useRef } from 'react';
import { listeners, type ListenerItem } from 'noclick';
import { WorkLiveContext } from '@/sdk/live';
import { invalidateV1 } from '@/sdk/useV1';
import { useWorkV1 } from '../agents/reads';

export const machineListenersKey = (machineId: string) => `work:machine:${machineId}:listeners`;

/** What machine `machineId` runs (as `userId`, one of the account's users, where it's theirs). */
export function useMachineListeners(machineId: string, userId: string | null) {
    const read = useWorkV1(machineListenersKey(machineId), (client) => listeners({ client, machine: machineId, ...(userId ? { user: userId } : {}) }));
    useListenerFrames(machineId, read.data);
    return read;
}

function useListenerFrames(machineId: string, shown: readonly ListenerItem[] | undefined) {
    const live = useContext(WorkLiveContext);
    const ids = useRef(new Set<string>());
    ids.current = new Set((shown ?? []).map((l) => l.id));
    useEffect(() => {
        if (!live) return;
        return live.on('platform:resource', (frame) => {
            if ((frame.kind === 'machine' && frame.id === machineId) || (frame.kind === 'trigger' && ids.current.has(frame.id))) invalidateV1(machineListenersKey(machineId));
        });
    }, [live, machineId]);
}
