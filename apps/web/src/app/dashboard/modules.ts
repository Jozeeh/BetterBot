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
  ToggleRight,
  Trophy,
  UserCog,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface ModuleChild {
  key: string;
  label: string;
  /** Fragmento que se añade a la ruta del módulo padre, por ejemplo `?tab=roles`. */
  query?: string;
  icon?: LucideIcon;
}

export interface ModuleDefinition {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Ruta relativa al servidor (o al bot cuando es un módulo de bot). */
  href: string;
  /** Submenús que se despliegan bajo el módulo. */
  children?: ModuleChild[];
}

/**
 * Módulos que se muestran en la barra lateral. El orden es el de uso más común:
 * primero lo que se configura una vez, después lo operativo.
 */
export const guildModules: ModuleDefinition[] = [
  { key: 'setup', label: 'Configuración rápida', icon: Wand2, href: 'setup' },
  { key: 'modules', label: 'Módulos', icon: ToggleRight, href: 'modules' },
  {
    key: 'logging',
    label: 'Registros',
    icon: ScrollText,
    href: 'logging',
    children: [
      { key: 'logging-channels', label: 'Canales', query: '#canales' },
      { key: 'logging-events', label: 'Eventos', query: '#eventos' },
    ],
  },
  {
    key: 'moderation',
    label: 'Moderación',
    icon: Shield,
    href: 'moderation',
    children: [
      { key: 'moderation-settings', label: 'Ajustes', query: '#ajustes' },
      { key: 'moderation-cases', label: 'Casos', query: '#casos' },
    ],
  },
  {
    key: 'automod',
    label: 'Automod',
    icon: ShieldAlert,
    href: 'automod',
    children: [
      { key: 'automod-rules', label: 'Reglas', query: '#reglas' },
      { key: 'automod-channels', label: 'Canales especiales', query: '#canales-especiales' },
    ],
  },
  { key: 'auto-purge', label: 'Auto-purge', icon: Timer, href: 'auto-purge' },
  {
    key: 'roles',
    label: 'Roles',
    icon: UserCog,
    href: 'roles',
    children: [{ key: 'roles-autoroles', label: 'Autoroles y programados', query: '#autoroles' }],
  },
  { key: 'ranks', label: 'Rangos', icon: Award, href: 'ranks' },
  { key: 'reactionroles', label: 'Reaction roles', icon: Ticket, href: 'reactionroles' },
  {
    key: 'tags',
    label: 'Tags y triggers',
    icon: Tags,
    href: 'tags',
    children: [
      { key: 'tags-editor', label: 'Editor', query: '#editor' },
      { key: 'tags-aliases', label: 'Aliases', query: '#aliases' },
      { key: 'tags-sharing', label: 'Compartir', query: '#compartir' },
    ],
  },
  { key: 'embeds', label: 'Embeds', icon: FileText, href: 'embeds' },
  {
    key: 'welcome',
    label: 'Bienvenidas',
    icon: Sparkles,
    href: 'welcome',
    children: [
      { key: 'welcome-join', label: 'Entrada', query: '#entrada' },
      { key: 'welcome-leave', label: 'Despedida y baneo', query: '#despedida' },
    ],
  },
  { key: 'starboard', label: 'Starboard', icon: Star, href: 'starboard' },
  {
    key: 'feeds',
    label: 'Feeds',
    icon: Newspaper,
    href: 'feeds',
    children: [
      { key: 'feeds-roles', label: 'Feeds de rol', query: '#feeds-rol' },
      { key: 'feeds-sources', label: 'Fuentes', query: '#fuentes' },
    ],
  },
  {
    key: 'levels',
    label: 'Niveles',
    icon: BarChart3,
    href: 'levels',
    children: [
      { key: 'levels-config', label: 'Configuración', query: '#configuracion' },
      { key: 'levels-cards', label: 'Tarjetas', query: '#tarjetas' },
    ],
  },
  { key: 'suggestions', label: 'Sugerencias', icon: ListChecks, href: 'suggestions' },
  { key: 'polls', label: 'Encuestas', icon: Gauge, href: 'polls' },
  {
    key: 'utilities',
    label: 'Utilidades',
    icon: Boxes,
    href: 'utilities',
    children: [
      { key: 'utilities-sticky', label: 'Mensajes fijados', query: '#fijados' },
      { key: 'utilities-highlights', label: 'Destacados', query: '#destacados' },
    ],
  },
  {
    key: 'voicelink',
    label: 'Voz y cumpleaños',
    icon: Mic,
    href: 'voicelink',
    children: [
      { key: 'voicelink-voice', label: 'Enlace de voz', query: '#voz' },
      { key: 'voicelink-birthdays', label: 'Cumpleaños', query: '#cumpleanos' },
    ],
  },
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
