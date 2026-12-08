// The kinds of thing an account owns, as Resources and the sidebar name them (kindData.ts), each with its icon.
// Kept apart from the model so the sidebar can list them without loading it.
import { AppWindow, BookOpen, Brain, Database, FileText, FolderGit2, Globe, HardDrive, KeyRound, Mail, Phone, Server, UsersRound, type LucideIcon } from 'lucide-react';
import { KIND_DATA, type KindData, type KindId } from './kindData';

export { INNER_PARAMS, resourceAddress, type KindId } from './kindData';

export interface KindDef extends KindData {
    icon: LucideIcon;
}

const ICONS: Record<KindId, LucideIcon> = {
    agents: UsersRound,
    numbers: Phone,
    domains: Globe,
    email: Mail,
    apps: AppWindow,
    databases: Database,
    storage: HardDrive,
    skills: BookOpen,
    memories: Brain,
    machines: Server,
    secrets: KeyRound,
    repos: FolderGit2,
    files: FileText,
};

export const KINDS: KindDef[] = KIND_DATA.map((kind) => ({ ...kind, icon: ICONS[kind.id] }));

export function kindDef(id: KindId): KindDef {
    return KINDS.find((k) => k.id === id)!;
}
