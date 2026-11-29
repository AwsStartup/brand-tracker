import { useEffect, useId, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Choices {
  billing: boolean;
  research: boolean;
  collectionDigest: boolean;
}

interface Preferences extends Choices {
  email: string;
  available: boolean;
  verified: boolean;
  canReceiveCollection: boolean;
}

interface HistoryRow {
  id?: string;
  subject: string;
  detail: string;
}

interface EmailApi {
  preferences(): Promise<Preferences>;
  requestCode(): Promise<void>;
  verifyCode(code: string): Promise<void>;
  save(choices: Choices): Promise<void>;
  history(): Promise<HistoryRow[]>;
}

type EmailWindow = Window & {
  BrandTrackerAccountNotifications?: EmailApi;
  businessSession?: { user?: { id: string } | null };
};

const choiceOptions = [
  ['billing', 'Thanh toán, sắp hết gói và hạn mức'],
  ['research', 'Kết quả nghiên cứu và tìm trực tiếp'],
  ['collectionDigest', 'Bản tin thu thập hằng ngày · 08:00 giờ Việt Nam'],
] as const;

const messageText = (error: unknown) => error instanceof Error
  ? error.message
  : 'Chưa cập nhật được thông báo email. Vui lòng thử lại.';

function PreferencesContent({ owner }: { owner: string }) {
  const app = window as EmailWindow;
  const client = app.BrandTrackerAccountNotifications;
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempts, setAttempts] = useState(0);
  const codeId = useId();
  const choiceId = useId();

  useEffect(() => {
    let current = true;
    if (!client) {
      setError('Chưa kết nối được tùy chọn email. Hãy tải lại trang.');
      return;
    }
    client.preferences().then(
      result => { if (current && app.businessSession?.user?.id === owner) setPreferences(result); },
      failure => { if (current && app.businessSession?.user?.id === owner) setError(messageText(failure)); },
    );
    return () => { current = false; };
  }, [app, client, owner, attempts]);

  async function run(work: () => Promise<void>) {
    if (busy || app.businessSession?.user?.id !== owner) return;
    setError('');
    setNotice('');
    setBusy(true);
    try { await work(); }
    catch (failure) {
      if (app.businessSession?.user?.id === owner) setError(messageText(failure));
    } finally {
      if (app.businessSession?.user?.id === owner) setBusy(false);
    }
  }

  if (!preferences || !client) {
    return error ? (
      <div className="grid justify-items-start gap-3">
        <Alert variant="destructive" appearance="outline" role="alert"><AlertDescription>{error}</AlertDescription></Alert>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => {
          setError('');
          setAttempts(value => value + 1);
        }}>Thử lại</Button>
      </div>
    ) : <p role="status" className="text-sm">Đang tải tùy chọn email…</p>;
  }

  const verify = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code'));
    void run(async () => {
      await client.verifyCode(code);
      const result = await client.preferences();
      if (app.businessSession?.user?.id === owner) setPreferences(result);
    });
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!preferences?.verified) return;
    void run(async () => {
      await client.save({
        billing: preferences.billing,
        research: preferences.research,
        collectionDigest: preferences.canReceiveCollection && preferences.collectionDigest,
      });
      if (app.businessSession?.user?.id === owner) setNotice('Đã lưu tùy chọn nhận email.');
    });
  };

  return (
    <div className="grid gap-4 pt-2 text-sm">
      <div className="grid justify-items-start gap-1">
        <p className="font-medium [overflow-wrap:anywhere]">{preferences.email}</p>
        <p>{preferences.available
          ? 'Dịch vụ email đã cấu hình.'
          : 'Server chưa cấu hình gửi email. Email chỉ được gửi khi dịch vụ sẵn sàng.'}</p>
        {preferences.verified && <Badge variant="outline">✓ Email đã xác minh</Badge>}
      </div>
      {!preferences.verified && (
        <div className="grid justify-items-start gap-3">
          <p>Xác minh địa chỉ để chọn thông báo bạn muốn nhận.</p>
          <Button type="button" variant="outline" className="min-h-11" disabled={!preferences.available || busy} onClick={() => void run(async () => {
            await client.requestCode();
            if (app.businessSession?.user?.id === owner) setNotice('Đã xếp email vào hàng đợi. Mã có hiệu lực 20 phút; chờ 2 phút trước khi yêu cầu mã mới.');
          })}>Gửi mã xác minh</Button>
          <form className="flex flex-wrap items-end gap-2" onSubmit={verify}>
            <div className="grid gap-2">
              <Label htmlFor={codeId}>Mã xác minh</Label>
              <Input id={codeId} name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
                required autoComplete="one-time-code" disabled={busy} className="min-h-11 max-w-40" />
            </div>
            <Button type="submit" disabled={busy} className="min-h-11">Xác minh</Button>
          </form>
        </div>
      )}
      <form className="grid justify-items-start gap-2" onSubmit={save}>
        {choiceOptions.filter(([name]) => name !== 'collectionDigest' || preferences.canReceiveCollection).map(([name, title]) => {
          const id = choiceId + name;
          return (
            <div key={name} className="flex min-h-11 items-center gap-3">
              <Checkbox id={id} checked={preferences[name]} disabled={!preferences.verified || busy}
                onCheckedChange={checked => setPreferences(current => current && { ...current, [name]: checked === true })} />
              <Label htmlFor={id} className="flex min-h-11 cursor-pointer items-center leading-snug">{title}</Label>
            </div>
          );
        })}
        <Button type="submit" className="min-h-11" disabled={!preferences.verified || busy}>Lưu tùy chọn</Button>
      </form>
      <div className="grid justify-items-start gap-2">
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void run(async () => {
          const history = await client.history();
          if (app.businessSession?.user?.id === owner) setRows(history);
        })}>Lịch sử email</Button>
        {rows && (rows.length ? (
          <ul className="m-0 grid w-full list-none gap-2 p-0">
            {rows.map((row, index) => (
              <li key={row.id ?? index} className="rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                <strong>{row.subject}</strong><p>{row.detail}</p>
              </li>
            ))}
          </ul>
        ) : <p>Chưa có email.</p>)}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <Alert variant="destructive" appearance="outline" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  );
}

export function MetronicEmailPreferences({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardContent>
        <details id="email-preferences" onToggle={event => setOpen(event.currentTarget.open)}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Thông báo email</summary>
          {open && <PreferencesContent owner={owner} />}
        </details>
      </CardContent>
    </Card>
  );
}
