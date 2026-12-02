import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookMarked,
  Bot,
  Boxes,
  Brush,
  ClipboardList,
  Command,
  Crown,
  FileText,
  Gauge,
  Hash,
  Layers,
  ListChecks,
  Lock,
  MessageSquare,
  Mic,
  Newspaper,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  Tags,
  Ticket,
  Timer,
  Trophy,
  UserCog,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface ModuleDefinition {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Ruta relativa al servidor. */
  href: string;
}

/**
 * Módulos que se muestran en la barra lateral. El orden es el de uso más común:
 * primero lo que se configura una vez, después lo operativo.
 */
export const guildModules: ModuleDefinition[] = [
  { key: 'setup', label: 'Configuración rápida', icon: Wand2, href: 'setup' },
  { key: 'logging', label: 'Registros', icon: ScrollText, href: 'logging' },
  { key: 'moderation', label: 'Moderación', icon: Shield, href: 'moderation' },
  { key: 'automod', label: 'Automod', icon: ShieldAlert, href: 'automod' },
  { key: 'auto-purge', label: 'Auto-purge', icon: Timer, href: 'auto-purge' },
  { key: 'roles', label: 'Roles', icon: UserCog, href: 'roles' },
  { key: 'ranks', label: 'Rangos', icon: Award, href: 'ranks' },
  { key: 'reactionroles', label: 'Reaction roles', icon: Ticket, href: 'reactionroles' },
  { key: 'tags', label: 'Tags y triggers', icon: Tags, href: 'tags' },
  { key: 'embeds', label: 'Embeds', icon: FileText, href: 'embeds' },
  { key: 'welcome', label: 'Bienvenidas', icon: Sparkles, href: 'welcome' },
  { key: 'starboard', label: 'Starboard', icon: Star, href: 'starboard' },
  { key: 'feeds', label: 'Feeds', icon: Newspaper, href: 'feeds' },
  { key: 'levels', label: 'Niveles', icon: BarChart3, href: 'levels' },
  { key: 'suggestions', label: 'Sugerencias', icon: ListChecks, href: 'suggestions' },
  { key: 'polls', label: 'Encuestas', icon: Gauge, href: 'polls' },
  { key: 'utilities', label: 'Utilidades', icon: Boxes, href: 'utilities' },
  { key: 'voicelink', label: 'Voz y cumpleaños', icon: Mic, href: 'voicelink' },
];

/** Secciones del panel que no dependen de un servidor concreto. */
export const botModules: ModuleDefinition[] = [
  { key: 'overview', label: 'Resumen', icon: Bot, href: '' },
  { key: 'commands', label: 'Comandos', icon: Command, href: 'commands' },
  { key: 'weblogs', label: 'Weblogs', icon: ClipboardList, href: 'weblogs' },
  { key: 'personalize', label: 'Personalización', icon: Brush, href: 'personalize' },
];

export const icons = {
  Activity,
  Bell,
  BookMarked,
  Crown,
  Hash,
  Layers,
  Lock,
  MessageSquare,
  Settings,
  Trophy,
  Users,
  Zap,
} satisfies Record<string, LucideIcon>;
