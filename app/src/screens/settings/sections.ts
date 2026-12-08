// Settings' sections as the web draws them: the table (sectionTable.ts, free of the DOM), each section with its Lucide
// icon.
import { BarChart3, Bell, Brain, Building2, Code2, CreditCard, Eye, Layers, Smartphone, type LucideIcon } from 'lucide-react';
import { visibleSections as sectionsIn, type SectionContext, type SettingsSectionEntry, type SettingsSectionIcon } from './sectionTable';

// Hosts read these from here too.
export { SETTINGS_SECTION_DEFS, type SectionContext, type SettingsSectionId } from './sectionTable';

const ICONS: Record<SettingsSectionIcon, LucideIcon> = {
    'bar-chart-3': BarChart3,
    layers: Layers,
    'credit-card': CreditCard,
    'building-2': Building2,
    brain: Brain,
    bell: Bell,
    smartphone: Smartphone,
    eye: Eye,
    'code-2': Code2,
};

export interface VisibleSettingsSection extends Omit<SettingsSectionEntry, 'icon'> {
    icon: LucideIcon;
}

/** The sections an account in `context` sees, less the `hidden` ones its host shows as pages of their own. */
export function visibleSections(context: SectionContext, hidden: readonly string[] = []): VisibleSettingsSection[] {
    return sectionsIn(context, hidden).map((s) => ({ ...s, icon: ICONS[s.icon] }));
}

export interface SectionGroup {
    label: string;
    items: VisibleSettingsSection[];
}
