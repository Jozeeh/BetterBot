'use client';

import { Fragment, useId, useState } from 'react';
import { Input } from '@betterbot/ui';
import { ChannelTypes, type SendableChannel } from '@betterbot/discord';

export interface ChannelOptions {
  channels: SendableChannel[];
  /** Motivo por el que no se pudo cargar la lista; activa la entrada manual. */
  error: string | null;
}

/** Nombre legible de un canal, o su ID si no está en la lista. */
export function channelLabel(channels: SendableChannel[], id: string): string {
  const channel = channels.find((entry) => entry.id === id);
  return channel ? `#${channel.name}` : id;
}

/**
 * Selector de canal con los canales reales del servidor. Si la lista no está
 * disponible, o el usuario lo prefiere, permite escribir el ID a mano.
 */
export function ChannelPicker({
  options,
  value,
  onChange,
  label,
  emptyLabel = 'Elige un canal',
  disabled,
}: {
  options: ChannelOptions;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  emptyLabel?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const unavailable = options.error !== null || options.channels.length === 0;
  const [manual, setManual] = useState(false);

  if (unavailable || manual) {
    return (
      <div className="flex flex-col gap-1">
        <Input
          id={id}
          label={label}
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          placeholder="ID del canal, por ejemplo 123456789012345678"
          inputMode="numeric"
          disabled={disabled}
        />
        {!unavailable && (
          <button
            type="button"
            onClick={() => setManual(false)}
            className="self-start text-xs text-accent hover:underline"
          >
            Elegir de la lista
          </button>
        )}
      </div>
    );
  }

  const groups = new Map<string, { label: string | null; channels: SendableChannel[] }>();
  for (const channel of options.channels) {
    const key = channel.categoryId ?? '';
    const group = groups.get(key) ?? { label: channel.category, channels: [] };
    group.channels.push(channel);
    groups.set(key, group);
  }

  const known = options.channels.some((channel) => channel.id === value);

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="h-10 rounded-md border border-border-strong bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-60"
      >
        <option value="">{emptyLabel}</option>
        {value && !known && <option value={value}>Canal {value} (no está en la lista)</option>}
        {[...groups.entries()].map(([key, group]) => {
          const items = group.channels.map((channel) => (
            <option key={channel.id} value={channel.id}>
              {channel.type === ChannelTypes.GuildAnnouncement ? '📢 ' : '# '}
              {channel.name}
            </option>
          ));
          return key ? (
            <optgroup key={key} label={group.label ?? key}>
              {items}
            </optgroup>
          ) : (
            <Fragment key="sin-categoria">{items}</Fragment>
          );
        })}
      </select>
      <button
        type="button"
        onClick={() => setManual(true)}
        disabled={disabled}
        className="self-start text-xs text-text-muted hover:text-text-secondary hover:underline"
      >
        Escribir el ID a mano
      </button>
    </div>
  );
}
