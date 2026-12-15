// Author: RAUSHAN KUMAR CHAUDHARY
import { Bell, Cloud, History, PanelTop, ShieldCheck, SlidersHorizontal, User, Waypoints, type LucideIcon } from 'lucide-react';
import { t as tr } from '@/lib/i18n';

export type ProfileTab = 'profile' | 'security' | 'preferences' | 'notifications' | 'api' | 'sessions' | 'activity' | 'techshan';

export const PROFILE_TABS: { id: ProfileTab; label: string; icon: LucideIcon }[] = [
  { id: 'profile', get label() { return tr('Profile'); }, icon: User },
  { id: 'security', get label() { return tr('Security'); }, icon: ShieldCheck },
  { id: 'preferences', get label() { return tr('Preferences'); }, icon: SlidersHorizontal },
  { id: 'notifications', get label() { return tr('Notifications'); }, icon: Bell },
  { id: 'api', get label() { return tr('API Access'); }, icon: Waypoints },
  { id: 'sessions', get label() { return tr('Sessions'); }, icon: PanelTop },
  { id: 'techshan', get label() { return tr('techshan.app'); }, icon: Cloud },
  { id: 'activity', get label() { return tr('Activity'); }, icon: History },
];

export const isProfileTab = (v: string | null | undefined): v is ProfileTab => PROFILE_TABS.some((t) => t.id === v);
