import type { LucideIcon } from 'lucide-react';
import { Bell, Mail, MessageCircle, MessageSquare } from 'lucide-react';
import { channelLabel } from '../notificationUtils';

const ICONS: Record<string, LucideIcon> = {
  SMS: MessageSquare,
  EMAIL: Mail,
  WHATSAPP: MessageCircle,
  IN_APP: Bell,
};

/** Channel name with its icon, e.g. "✉ E-mail". */
export function ChannelBadge({ channel }: { channel: string }) {
  const Icon = ICONS[channel] ?? MessageSquare;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <Icon size={13} className="text-slate-500" aria-hidden />
      {channelLabel(channel)}
    </span>
  );
}
