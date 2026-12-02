'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { requestBotImage, updateBotProfile } from './actions';

export function PersonalizeForm({
  botId,
  initial,
}: {
  botId: string;
  initial: { name: string; description: string; avatarUrl: string; bannerUrl: string };
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSaveProfile() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await updateBotProfile(botId, {
        name: values.name,
        description: values.description,
      });
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        return;
      }
      setSaved(true);
    } catch {
      setError('No se pudo guardar el perfil');
    } finally {
      setSaving(false);
    }
  }

  async function handleImage(kind: 'avatar' | 'banner') {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const url = kind === 'avatar' ? values.avatarUrl : values.bannerUrl;
      const result = await requestBotImage(botId, kind, url);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo actualizar la imagen');
        return;
      }
      setSaved(true);
    } catch {
      setError('No se pudo actualizar la imagen');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">Perfil</h2>
        <div className="grid gap-4">
          <Input
            label="Nombre del bot"
            value={values.name}
            onChange={(event) => setValues({ ...values, name: event.target.value })}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">Descripción</span>
            <textarea
              value={values.description}
              onChange={(event) => setValues({ ...values, description: event.target.value })}
              rows={2}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Button type="button" onClick={handleSaveProfile} loading={saving}>
            Guardar perfil
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-1 text-sm font-medium text-text-primary">Imágenes</h2>
        <p className="mb-4 text-xs text-text-muted">
          Indica una dirección pública. La imagen se aplica al bot en la siguiente conexión.
        </p>
        <div className="grid gap-4">
          <Input
            label="URL del avatar"
            value={values.avatarUrl}
            onChange={(event) => setValues({ ...values, avatarUrl: event.target.value })}
            placeholder="https://ejemplo.com/avatar.png"
          />
          <Input
            label="URL del banner"
            value={values.bannerUrl}
            onChange={(event) => setValues({ ...values, bannerUrl: event.target.value })}
            placeholder="https://ejemplo.com/banner.png"
          />
        </div>
        <div className="mt-4 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleImage('avatar')}
            loading={saving}
            disabled={!values.avatarUrl.trim()}
          >
            Aplicar avatar
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleImage('banner')}
            loading={saving}
            disabled={!values.bannerUrl.trim()}
          >
            Aplicar banner
          </Button>
        </div>
      </section>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Cambios guardados.</Alert>}
    </div>
  );
}
