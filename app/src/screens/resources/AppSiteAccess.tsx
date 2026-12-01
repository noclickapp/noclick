// Who can open an app's site (`Project.access`), on its page under Resources and on its console page: anyone with
// the address (every app's unless its owner turns this on), or only people who can see it in NoClick, whom the site
// asks to sign in. A change applies at once, and what NoClick adds to it (that the front door isn't keeping it private
// yet, or why it's refused) is said with it. While it's private: the paths it leaves open, and a way to sign everyone
// out. An app NoClick publishes from an automation has none of this.
import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { ChoiceList, type Choice } from '@/ui/ChoiceList';
import { errorText } from '@/screens/console/pages/resources/shared';
import type { Project, SiteAccess } from 'noclick';
import { usePlatformResources } from './platform';
import { ConfirmAction, Section } from './ui';

export const SITE_ACCESS: readonly (Choice<SiteAccess> & { sentence: string })[] = [
    {
        value: 'public',
        label: 'Anyone with the address',
        description: 'Whoever opens its address sees the site.',
        sentence: 'Anyone with its address opens it.',
    },
    {
        value: 'account',
        label: 'Only people who can see it in NoClick',
        description: 'It asks for a NoClick sign-in and lets in you and the people of a space it’s shared with.',
        sentence: 'Only people who can see it in NoClick open it now; anyone else is asked to sign in.',
    },
];

function notesOf(project: Project): string[] {
    return Array.isArray(project.raw.notes) ? (project.raw.notes as string[]) : [];
}

/** The choice itself, with the open paths and "Sign everyone out" while it's private; `onChanged` after each change. */
export function SiteAccessChoice({ project, onChanged }: { project: Project; onChanged?: () => void }) {
    const [value, setValue] = useState<SiteAccess>(project.access);
    const [busy, setBusy] = useState(false);
    useEffect(() => setValue(project.access), [project.access]);
    if (project.published) return null;
    const change = async (next: SiteAccess) => {
        if (busy || next === value) return;
        const was = value;
        setValue(next);
        setBusy(true);
        try {
            await project.update({ access: next });
            onChanged?.();
            toast([SITE_ACCESS.find((o) => o.value === next)!.sentence, ...notesOf(project)].join(' '));
        } catch (e) {
            setValue(was);
            toast(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const signOut = async () => {
        await project.revokeAccess();
        onChanged?.();
        toast(notesOf(project).join(' ') || 'Everyone was signed out of it.');
    };
    const open = project.accessPublicPaths;
    return (
        <div data-testid="site-access" className="flex flex-col gap-2">
            <ChoiceList
                label="Who can open it"
                value={value}
                onChange={(next) => void change(next)}
                options={SITE_ACCESS.map((o) => ({ ...o, disabled: busy }))}
            />
            {value === 'account' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                    <p className="m-0 text-[12.5px] text-muted-foreground">
                        {open.length ? (
                            <>
                                Open to anyone: <span className="font-mono text-foreground/85">{open.join(', ')}</span>
                            </>
                        ) : (
                            'Every page asks for a sign-in, a webhook’s or sign-in callback’s too, unless its path is left open (access_public_paths).'
                        )}
                    </p>
                    <ConfirmAction quiet label="Sign everyone out" confirm="Sign out" icon={LogOut} onConfirm={signOut} />
                </div>
            )}
        </div>
    );
}

/** The app's page under Resources: who can open its site. */
export function AppSiteAccess({ project }: { project: Project }) {
    const platform = usePlatformResources();
    if (project.published) return null;
    return (
        <Section title="Who can open it">
            <div className="max-w-[72ch]">
                <SiteAccessChoice project={project} onChanged={() => platform?.refresh()} />
            </div>
        </Section>
    );
}
