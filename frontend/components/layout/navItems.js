import { Gauge, ListTree, Flame, GitBranch, Users, FileText, Radio, Sparkles, Settings } from 'lucide-react';
export const NAV = [{
  href: '/',
  label: 'Overview',
  icon: Gauge
}, {
  href: '/sessions',
  label: 'Sessions',
  icon: ListTree
}, {
  href: '/heatmaps',
  label: 'Heatmaps',
  icon: Flame
}, {
  href: '/funnels',
  label: 'Funnels',
  icon: GitBranch
}, {
  href: '/users',
  label: 'Users',
  icon: Users
}, {
  href: '/pages-analytics',
  label: 'Pages',
  icon: FileText
}, {
  href: '/live',
  label: 'Live',
  icon: Radio
}, {
  href: '/insights',
  label: 'Insights',
  icon: Sparkles
}, { href: '/projects', label: 'Projects', icon: Settings }];
export function isActiveRoute(pathname, href) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}