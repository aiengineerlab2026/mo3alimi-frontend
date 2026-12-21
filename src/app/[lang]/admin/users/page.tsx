import { notFound } from 'next/navigation';
import { Search, UserCheck, UserX } from 'lucide-react';
import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';
import { setUserDisabledAction } from '@/features/admin/actions';

const schema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      username: z.string(),
      email: z.string().nullable(),
      displayName: z.string(),
      role: z.enum(['admin', 'teacher', 'student']),
      disabled: z.boolean(),
      lastLoginAt: z.string().nullable(),
    }),
  ),
});
const querySchema = z.object({ q: z.string().max(100).optional().catch(undefined), role: z.enum(['teacher', 'student', 'admin']).optional().catch(undefined) });

export default async function Users({ params, searchParams }: PageProps<'/[lang]/admin/users'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const query = querySchema.parse(await searchParams);
  const qs = new URLSearchParams({ limit: '100', ...(query.q ? { q: query.q } : {}), ...(query.role ? { role: query.role } : {}) });
  const [d, { items }] = await Promise.all([getDictionary(lang), authedFetch(`/api/v1/admin/users?${qs.toString()}`, schema)]);
  const t = d.admin;
  const roleName = { admin: t.admins, teacher: t.teachers, student: t.students };
  const df = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Page>
      <PageHeader title={t.users} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Label className="sr-only" htmlFor="q">{t.search}</Label>
        <Input id="q" name="q" defaultValue={query.q} placeholder={t.search} maxLength={100} className="h-10 flex-1 rounded-xl px-3" />
        <Label className="sr-only" htmlFor="role">{t.role}</Label>
        <NativeSelect id="role" name="role" defaultValue={query.role ?? ''} className="h-10 rounded-xl">
          <NativeSelectOption value="">{t.role}</NativeSelectOption>
          {(['teacher', 'student', 'admin'] as const).map((r) => (
            <NativeSelectOption key={r} value={r}>
              {roleName[r]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit" className="h-10 rounded-xl px-4">
            <Search aria-hidden="true" />
          {t.search}
        </Button>
      </form>
      {items.length === 0 ? (
        <EmptyState title={t.noUsers} body="" />
      ) : (
        <div className="rounded-2xl border border-line">
          <Table>
            <TableHeader className="bg-field">
              <TableRow>
                {[d.auth.displayName, d.auth.username, t.role, t.lastLogin, t.state, ''].map((h, i) => (
                  <TableHead key={i} className="text-subtle">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.displayName}</TableCell>
                  <TableCell dir="ltr">{u.username}</TableCell>
                  <TableCell>{roleName[u.role]}</TableCell>
                  <TableCell>{u.lastLoginAt ? df.format(new Date(u.lastLoginAt)) : t.never}</TableCell>
                  <TableCell>
                    <Badge variant={u.disabled ? 'destructive' : 'secondary'}>{u.disabled ? t.disabled : t.enabled}</Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    {u.role === 'admin' ? null : (
                      <form action={setUserDisabledAction}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="disabled" value={String(!u.disabled)} />
                        <Button type="submit" variant="outline" size="sm">
                      {u.disabled ? <UserCheck aria-hidden="true" /> : <UserX aria-hidden="true" />}
                          {u.disabled ? t.enable : t.disable}
                        </Button>
                      </form>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  );
}
