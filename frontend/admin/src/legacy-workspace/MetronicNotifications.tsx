import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bell, CircleAlert, Mail, X } from 'lucide-react';
import { Alert, AlertDescription, AlertIcon } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';

interface EmailNotification {
  id: string;
  subject: string;
  state: string;
  createdUtc: string;
}

type HistoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; items: EmailNotification[] };

const stateLabels: ReadonlyMap<string, string> = new Map([
  ['Pending', 'Chờ gửi'],
  ['Sending', 'Đang gửi'],
  ['Sent', 'SMTP đã nhận'],
  ['Failed', 'Gửi thất bại'],
  ['Unknown', 'Chưa xác định đã gửi'],
  ['Cancelled', 'Đã hủy'],
  ['Expired', 'Hết hạn'],
]);

const timestampFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function activeOwner() {
  return (window as Window & {
    businessSession?: { user?: { id?: string } | null };
  }).businessSession?.user?.id ?? null;
}

function subscribeToOwner(callback: () => void) {
  const events = ['brandtracker:page', 'brandtracker:session-changed'];
  events.forEach(event => window.addEventListener(event, callback));
  return () => events.forEach(event => window.removeEventListener(event, callback));
}

function isEmailNotification(item: unknown): item is EmailNotification {
  if (item === null || typeof item !== 'object') return false;
  return ['id', 'subject', 'state', 'createdUtc'].every(
    key => typeof (item as Record<string, unknown>)[key] === 'string',
  );
}

function EmailHistory({ owner }: { owner: string }) {
  const [history, setHistory] = useState<HistoryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();

    async function loadHistory() {
      try {
        const response = await fetch('/api/account/notifications/history', {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: request.signal,
        });
        if (!response.ok) throw new Error('Email history unavailable');
        const items: unknown = await response.json();
        if (!Array.isArray(items) || !items.every(isEmailNotification)) {
          throw new Error('Invalid email history response');
        }
        if (!request.signal.aborted && activeOwner() === owner) {
          setHistory({ status: 'loaded', items });
        }
      } catch {
        if (!request.signal.aborted && activeOwner() === owner) {
          setHistory({ status: 'error' });
        }
      }
    }

    void loadHistory();
    return () => request.abort();
  }, [owner, attempt]);

  if (history.status === 'loading') {
    return (
      <div className="space-y-3 px-5 py-3" role="status">
        <span className="sr-only">Đang tải thông báo email</span>
        <Skeleton className="h-12 w-full" aria-hidden="true" />
        <Skeleton className="h-12 w-full" aria-hidden="true" />
        <Skeleton className="h-12 w-full" aria-hidden="true" />
      </div>
    );
  }

  if (history.status === 'error') {
    return (
      <div className="space-y-3 px-5 py-3">
        <Alert variant="destructive" appearance="outline" role="alert">
          <AlertIcon><CircleAlert aria-hidden="true" /></AlertIcon>
          <AlertDescription>Chưa tải được thông báo email.</AlertDescription>
        </Alert>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => {
          setHistory({ status: 'loading' });
          setAttempt(count => count + 1);
        }}>Thử lại</Button>
      </div>
    );
  }

  if (!history.items.length) {
    return <p role="status" className="px-5 py-8 text-center text-sm text-foreground">Chưa có thông báo email.</p>;
  }

  return (
    <ul aria-label="Lịch sử thông báo email" className="m-0 list-none p-0">
      {history.items.map(item => (
        <li key={item.id} className="flex gap-3 border-b border-border px-5 py-4 last:border-b-0">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
            <Mail size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">{item.subject}</div>
            <Badge variant="outline" size="sm">{stateLabels.get(item.state) ?? 'Trạng thái chưa xác định'}</Badge>
            {Number.isFinite(Date.parse(item.createdUtc)) && (
              <time className="block text-xs text-foreground" dateTime={item.createdUtc}>
                {timestampFormat.format(new Date(item.createdUtc))}
              </time>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function OwnerNotifications({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" mode="icon" variant="ghost" aria-label="Thông báo email" title="Thông báo email" className="size-11">
          <Bell size={19} aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent close={false} className="w-full max-w-full gap-0 overflow-hidden border-border p-0 sm:inset-5 sm:start-auto sm:h-auto sm:w-[500px] sm:max-w-none sm:rounded-lg">
        <SheetHeader className="border-b border-border p-5 pe-16 text-start">
          <SheetTitle>Thông báo email</SheetTitle>
          <SheetDescription className="text-foreground">Lịch sử gửi email cho tài khoản của bạn.</SheetDescription>
          <SheetClose asChild>
            <Button type="button" mode="icon" variant="ghost" className="absolute end-3 top-2 size-11" aria-label="Đóng thông báo">
              <X size={18} aria-hidden="true" />
            </Button>
          </SheetClose>
        </SheetHeader>
        <SheetBody className="flex min-h-0 grow flex-col p-0">
          <ScrollArea className="min-h-0 grow">
            {open && <EmailHistory owner={owner} />}
          </ScrollArea>
        </SheetBody>
        <SheetFooter className="border-t border-border p-3">
          <SheetClose asChild>
            <Button variant="outline" className="min-h-11" asChild>
              <a href="/account" data-nav="account">Cài đặt tài khoản</a>
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function MetronicNotifications() {
  const owner = useSyncExternalStore(subscribeToOwner, activeOwner);
  return owner ? <OwnerNotifications key={owner} owner={owner} /> : null;
}
