// The setup page over fixtures: each scene the agents page for Claude Code with Gmail and Linear, opened signed out (a
// start code, which makes the visitor's account) or signed in (the account's own setup code), at one point of the way
// (fixtures.ts), with no account and no network. `?scene=` picks one; with none, the index lists them. A host draws a
// scene in its own frame (`Frame`), as it draws the page.
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { createWorkLive, WorkLiveContext } from '@/sdk/live';
import { NOCLICK_SITE } from '@/screens/console/lib/site';
import { setupCodeSource } from '@/screens/chat/cards/localSetup';
import { WorkClientContext } from '@/screens/work/client';
import { LocalSetupPage } from '../LocalSetupPage';
import { startCodeSource } from '../startCode';
import { API, keepCode, SETUP, setupCodeClient, START_TERMS, startCodeFetch, type SetupSide, type SetupState } from '../fixtures';

export interface SetupScene {
    id: string;
    title: string;
    side: SetupSide;
    state: SetupState;
}

const STATES: { state: SetupState; title: string }[] = [
    { state: 'fresh', title: 'before copying' },
    { state: 'waiting', title: 'waiting for the agent' },
    { state: 'working', title: 'working' },
    { state: 'done', title: 'done' },
    { state: 'lapsed', title: 'its code lapsed' },
];

export const SETUP_SCENES: SetupScene[] = [
    ...STATES.map(({ state, title }) => ({ id: `start-${state}`, title: `Signed out: ${title}${state === 'done' ? ', with the claim' : ''}`, side: 'start' as const, state })),
    ...STATES.map(({ state, title }) => ({ id: `setup-${state}`, title: `Signed in: ${title}`, side: 'setup' as const, state })),
];

/** A frame for a scene where the host has none: the page centred, as setup draws it. */
function PlainFrame({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <div className="mx-auto flex min-h-screen w-full max-w-[720px] flex-col justify-center px-6 py-12">{children}</div>
        </div>
    );
}

export interface SetupLabProps {
    /** Where the lab is mounted, without a trailing slash. */
    basePath: string;
    /** NoClick's own site, for the guide the prompt names: empty where the lab is served from it. */
    site?: string;
    /** The host's frame around the page. */
    Frame?: ComponentType<{ children: ReactNode }>;
}

export default function SetupLab({ basePath, site = NOCLICK_SITE, Frame = PlainFrame }: SetupLabProps) {
    const [params] = useSearchParams();
    const scene = SETUP_SCENES.find((s) => s.id === params.get('scene'));
    // A scene reads what this browser keeps, so it draws in the browser alone, as setup does.
    const [drawn, setDrawn] = useState(false);
    useEffect(() => setDrawn(true), []);
    if (!scene) {
        return (
            <div className="min-h-screen bg-background text-foreground">
                <div className="mx-auto max-w-[720px] space-y-4 px-8 py-10">
                    <h1 className="text-[22px] font-semibold">Setup lab</h1>
                    <ul className="space-y-1.5">
                        {SETUP_SCENES.map((s) => (
                            <li key={s.id}>
                                <Link to={`${basePath}?scene=${s.id}`} className="text-[14px] text-foreground/80 hover:underline">
                                    {s.title}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        );
    }
    if (!drawn) return null;
    return (
        <Frame>
            <SetupScenePage key={scene.id} scene={scene} site={site} />
        </Frame>
    );
}

/** One scene's page, over its fixtures; nothing follows it live. */
export function SetupScenePage({ scene, site }: { scene: SetupScene; site: string }) {
    // Kept before the page reads what this browser holds.
    useState(() => keepCode(scene.state, scene.side));
    const live = useMemo(() => createWorkLive(), []);
    const where = useMemo(() => ({ baseUrl: API, fetch: startCodeFetch(scene.state) }), [scene.state]);
    const client = useMemo(() => setupCodeClient(scene.state), [scene.state]);
    const source = useMemo(
        () => (scene.side === 'start' ? startCodeSource(where, { visitor: () => 'ph_visitor_lab', follow: () => () => {} }) : setupCodeSource(client)),
        [scene, where, client]
    );
    return (
        <WorkLiveContext.Provider value={live}>
            <WorkClientContext.Provider value={client}>
                <LocalSetupPage
                    setup={SETUP}
                    source={source}
                    site={site}
                    start={scene.side === 'start' ? { where, terms: START_TERMS, creditUsd: 2 } : undefined}
                    onBack={() => window.history.back()}
                />
            </WorkClientContext.Provider>
        </WorkLiveContext.Provider>
    );
}
