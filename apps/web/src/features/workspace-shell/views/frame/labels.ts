import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';
import type { NavLabel, NavTitle, ScreenId } from '../../core/nav';

/** An entry's full name (sidebar, "More" sheet). */
export function navLabel(label: NavLabel): string {
  return match(label)
    .with('chat', () => t('workspaceShell.navChat'))
    .with('dashboard', () => t('workspaceShell.navDashboard'))
    .with('wissen', () => t('workspaceShell.navBrain'))
    .with('sandbox', () => t('workspaceShell.navSandbox'))
    .with('lage', () => t('workspaceShell.navCockpit'))
    .with('manufaktur', () => t('workspaceShell.navWorkshop'))
    .with('overview', () => t('workspaceShell.navOverview'))
    .with('ceo', () => t('workspaceShell.navCeo'))
    .with('team', () => t('workspaceShell.navTeam'))
    .with('approvals', () => t('workspaceShell.navApprovals'))
    .with('rights', () => t('workspaceShell.navRights'))
    .with('order', () => t('workspaceShell.navOrder'))
    .with('setup', () => t('workspaceShell.navSetup'))
    .with('handover', () => t('workspaceShell.navHandover'))
    .with('leaver', () => t('workspaceShell.navLeaver'))
    .with('deliveryNotes', () => t('workspaceShell.navDeliveryNotes'))
    .exhaustive();
}

/** An entry's short name for the phone's tab bar. */
export function navShort(label: NavLabel): string {
  return match(label)
    .with('chat', () => t('workspaceShell.tabChat'))
    .with('dashboard', () => t('workspaceShell.tabDashboard'))
    .with('lage', () => t('workspaceShell.tabCockpit'))
    .with('ceo', () => t('workspaceShell.tabCeo'))
    .with('team', () => t('workspaceShell.tabTeam'))
    .otherwise(() => navLabel(label));
}

/** A screen's name as the switcher's large title. */
export function screenTitle(id: ScreenId): string {
  return match(id)
    .with('chat', () => t('workspaceShell.navChat'))
    .with('dashboard', () => t('workspaceShell.tabDashboard'))
    .with('wissen', () => t('workspaceShell.navBrain'))
    .with('sandbox', () => t('workspaceShell.navSandbox'))
    .with('lage', () => t('workspaceShell.tabCockpit'))
    .with('manufaktur', () => t('workspaceShell.navWorkshop'))
    .exhaustive();
}

/** What one does on a screen, under the switcher's title. */
export function screenMotto(id: ScreenId): string {
  return match(id)
    .with('chat', () => t('workspaceShell.mottoChat'))
    .with('dashboard', () => t('workspaceShell.mottoDashboard'))
    .with('wissen', () => t('workspaceShell.mottoBrain'))
    .with('sandbox', () => t('workspaceShell.mottoSandbox'))
    .with('lage', () => t('workspaceShell.mottoCockpit'))
    .with('manufaktur', () => t('workspaceShell.mottoWorkshop'))
    .exhaustive();
}

export function navTitle(title: NavTitle): string {
  return match(title)
    .with('level1', () => t('workspaceShell.titleLevel1'))
    .with('level2', () => t('workspaceShell.titleLevel2'))
    .with('handover', () => t('workspaceShell.titleHandover'))
    .exhaustive();
}
