'use client';

import { Button, Input } from '@betterbot/ui';

interface Labels {
  twitch: string;
  twitchClientId: string;
  twitchClientSecret: string;
  youtube: string;
  youtubeApiKey: string;
  skip: string;
}

export function IntegrationsForm({
  labels,
  action,
  skip,
}: {
  labels: Labels;
  action: (formData: FormData) => void;
  skip: (formData: FormData) => void;
}) {
  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-4 rounded-lg border border-border-subtle p-4">
        <legend className="px-1 text-sm font-medium text-text-primary">{labels.twitch}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="twitchClientId" label={labels.twitchClientId} autoComplete="off" />
          <Input
            name="twitchClientSecret"
            label={labels.twitchClientSecret}
            type="password"
            autoComplete="off"
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-lg border border-border-subtle p-4">
        <legend className="px-1 text-sm font-medium text-text-primary">{labels.youtube}</legend>
        <Input
          name="youtubeApiKey"
          label={labels.youtubeApiKey}
          type="password"
          autoComplete="off"
        />
      </fieldset>

      <div className="flex items-center justify-between">
        <Button type="submit" variant="ghost" formAction={skip}>
          {labels.skip}
        </Button>
        <Button type="submit">Continuar</Button>
      </div>
    </form>
  );
}
