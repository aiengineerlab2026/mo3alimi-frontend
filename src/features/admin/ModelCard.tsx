'use client';

import { Loader2, PlugZap, Power } from 'lucide-react';
import { useActionState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Dictionary } from '@/i18n/get-dictionary';
import { activateModelAction, testModelAction, type ModelActionState } from './actions';

interface Model {
  key: string;
  displayName: string;
  provider: string;
  modelId: string | null;
  status: 'ready' | 'missing_credentials' | 'missing_model';
  active: boolean;
}

export function ModelCard({ m, t }: { m: Model; t: Dictionary['admin'] }) {
  const [test, testAction, testing] = useActionState<ModelActionState, FormData>(testModelAction, {});
  const [act, activate, activating] = useActionState<ModelActionState, FormData>(activateModelAction, {});
  const msg = (code?: string) => (code ? ((t as Record<string, string>)[`test_${code}`] ?? code) : null);
  const tone = { ready: 'bg-success-soft text-success', missing_credentials: 'bg-amber-soft text-alert', missing_model: 'bg-amber-soft text-alert' }[m.status];

  return (
    <Card className={cn('rounded-2xl shadow-none', m.active ? 'bg-brand-soft/40 ring-brand' : 'ring-line')}>
      <CardContent>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{m.displayName}</h2>
        {m.active ? <Badge>{t.active}</Badge> : null}
        <Badge variant="secondary" className={tone}>
          {t[`status_${m.status}`]}
        </Badge>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-subtle">{t.provider}</dt>
        <dd>{m.provider}</dd>
        <dt className="text-subtle">{t.modelId}</dt>
        <dd dir="ltr" className="text-start font-mono">{m.modelId ?? t.notSet}</dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <form action={testAction}>
          <input type="hidden" name="key" value={m.key} />
          <Button type="submit" variant="outline" disabled={testing} className="h-9 rounded-xl px-3">
            {testing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <PlugZap aria-hidden="true" />}
            {testing ? t.testing : t.test}
          </Button>
        </form>
        {m.active ? null : (
          <form action={activate}>
            <input type="hidden" name="key" value={m.key} />
            <Button type="submit" disabled={activating || m.status !== 'ready'} className="h-9 rounded-xl px-3">
              {activating ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Power aria-hidden="true" />}
              {activating ? t.activating : t.activate}
            </Button>
          </form>
        )}
      </div>
      {test.code ? (
        <p role="status" className={`mt-3 text-sm ${test.ok ? 'text-success' : 'text-alert'}`}>
          {msg(test.code)}
        </p>
      ) : null}
      {act.code && !act.ok ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {t.activateFailed}
        </p>
      ) : null}
      </CardContent>
    </Card>
  );
}
