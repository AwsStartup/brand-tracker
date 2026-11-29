import { useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { MetronicEmailPreferences } from './MetronicEmailPreferences';

interface Action {
  title: string;
  run: () => void | Promise<void>;
  disabled?: boolean;
}

interface AccountProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  entitlement: string;
  pricing: Action;
  signOut: Action;
}

interface Entitlement {
  plan: string;
  remaining: number;
  used: number;
  limit: number;
  period: string;
  quotaNote?: string;
  expiryNote?: string;
  upcomingCount: number;
  upcomingPeriods: { code: string; name: string; period: string }[];
  pendingOrder?: { label: string; action: Action };
  refresh: Action;
}

interface Plan {
  id: string;
  label: string;
  name: string;
  price: string;
  term?: string;
  description: string;
  quota: string;
  note?: string;
  featured?: boolean;
  action: Action;
}

interface AccountOrder {
  code: string;
  title: string;
  amount: string;
  status: string;
  created: string;
  action: Action;
}

interface CheckoutOrder {
  status: string;
  title: string;
  discount?: string;
  gatewayNotice?: string;
  note: string;
  bank?: {
    name: string;
    account: string;
    code: string;
    qr?: string;
    copyActions: Action[];
  };
  vnPay?: Action;
  actions?: Action[];
}

interface QuoteDraft {
  title: string;
  description: string;
  code: string;
  message: string;
  totals: { list: string; discount: string; amount: string } | null;
  checking: boolean;
  submitting: boolean;
  change: (code: string) => void;
  refresh: () => void | Promise<void>;
  confirm: Action;
}

interface Snapshot {
  profile: AccountProfile | null;
  entitlement: Entitlement | null;
  orders: AccountOrder[];
  plans: Plan[];
  pricingNote: string;
  checkout: CheckoutOrder | null;
  checkoutStatus: string;
  quote: QuoteDraft | null;
}

let snapshot: Snapshot = {
  profile: null, entitlement: null, orders: [], plans: [], pricingNote: '',
  checkout: null, checkoutStatus: '', quote: null,
};
const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};
const readSnapshot = () => snapshot;

function publish(update: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...update };
  listeners.forEach(callback => callback());
}

Object.assign(window, { BrandTrackerAccountUi: { publish } });

function Field({ label, ...props }: ComponentProps<typeof Input> & { label: string }) {
  return (
    <Label className="grid gap-2 leading-snug">
      {label}
      <Input className="min-h-11" {...props} />
    </Label>
  );
}

function FormCard({ id, title, submit, children }: {
  id: string;
  title: string;
  submit: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        <form id={id} className="grid min-w-0 gap-4">
          {children}
          <Button type="submit" className="min-h-11 justify-self-start whitespace-normal">{submit}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ActionButton({ action, variant = 'outline' }: {
  action: Action;
  variant?: ComponentProps<typeof Button>['variant'];
}) {
  const [busy, setBusy] = useState(false);

  async function handleAction() {
    setBusy(true);
    try { await action.run(); }
    finally { setBusy(false); }
  }

  return (
    <Button type="button" variant={variant} disabled={busy || action.disabled} className="min-h-11 whitespace-normal" onClick={handleAction}>
      {action.title}
    </Button>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <Alert appearance="outline" variant="secondary">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

function SubscriptionCard({ entitlement }: { entitlement: Entitlement | null }) {
  return (
    <section id="subscription-summary" hidden={!entitlement} aria-label="Gói và lượt sử dụng">
      {entitlement && (
        <Card>
          <CardHeader><CardTitle>{entitlement.plan}</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid grid-cols-3 gap-2">
              {[
                [entitlement.remaining, 'Lượt còn lại'],
                [entitlement.used, 'Lượt đã dùng'],
                [entitlement.limit, 'Lượt trong kỳ'],
              ].map(([value, label]) => (
                <div className="rounded-md border border-border p-2 sm:p-3" key={label}>
                  <dt className="text-xs">{label}</dt>
                  <dd className="m-0 text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <Progress
              value={entitlement.limit > 0 ? Math.round(100 * Math.min(entitlement.used, entitlement.limit) / entitlement.limit) : 0}
              aria-label={`Đã dùng ${entitlement.used} trong ${entitlement.limit} lượt`}
            />
            <p className="text-sm">{entitlement.period}</p>
            {entitlement.quotaNote && <Notice>{entitlement.quotaNote}</Notice>}
            {entitlement.expiryNote && <p className="text-sm">{entitlement.expiryNote}</p>}
            {entitlement.upcomingCount > 0 && (
              <div className="grid gap-2">
                <h3 className="text-sm font-semibold">{entitlement.upcomingCount} kỳ đã mua trước</h3>
                <p className="text-sm">Mỗi kỳ có hạn mức riêng. Lượt chưa dùng của kỳ trước không chuyển sang kỳ sau.</p>
                <ul className="m-0 grid list-none gap-2 p-0">
                  {entitlement.upcomingPeriods.map(period => (
                    <li key={period.code} className="rounded-lg border border-border p-3 text-sm">
                      <strong>{period.name}</strong>
                      <p>{period.period} · {period.code}</p>
                    </li>
                  ))}
                </ul>
                {entitlement.upcomingCount > entitlement.upcomingPeriods.length && (
                  <p className="text-sm">Hiển thị 10 kỳ gần nhất. Xem thêm trong lịch sử đơn hàng.</p>
                )}
              </div>
            )}
            {entitlement.pendingOrder && (
              <div className="grid justify-items-start gap-2">
                <Notice>{entitlement.pendingOrder.label}</Notice>
                <ActionButton action={entitlement.pendingOrder.action} />
              </div>
            )}
          </CardContent>
          <CardFooter className="py-3"><ActionButton action={entitlement.refresh} /></CardFooter>
        </Card>
      )}
    </section>
  );
}

function AccountPage() {
  const { profile, orders, entitlement } = useSyncExternalStore(subscribe, readSnapshot);
  return (
    <section className="page-view grid min-w-0 gap-5 text-foreground" data-page="account" hidden>
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Tài khoản</h1>
        <p className="text-sm">Quản lý thông tin đăng nhập, gói dịch vụ và hạn mức sử dụng.</p>
      </header>
      <div id="account-anonymous" className="grid gap-5 lg:grid-cols-2" hidden={!!profile}>
        <FormCard id="login-form" title="Chào mừng trở lại" submit="Đăng nhập">
          <Field label="Email" name="email" type="email" autoComplete="username" required maxLength={254} />
          <Field label="Mật khẩu" name="password" type="password" autoComplete="current-password" required maxLength={128} />
        </FormCard>
        <FormCard id="register-form" title="Tạo tài khoản BrandTracker" submit="Tạo tài khoản">
          <Field label="Tên của bạn" name="name" autoComplete="name" required maxLength={120} />
          <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
          <Field label="Mật khẩu mới" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          <p className="text-sm">Từ 12 ký tự. Đăng ký miễn phí.</p>
        </FormCard>
      </div>
      <div id="account-signed-in" className="grid min-w-0 gap-5" hidden={!profile}>
        <Card id="account-summary">
          {profile && <>
            <CardHeader>
              <CardTitle className="[overflow-wrap:anywhere]">{profile.name}</CardTitle>
              <Badge appearance="outline" variant="outline">{profile.role}</Badge>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <p className="[overflow-wrap:anywhere]">{profile.email}</p>
              <p>{profile.entitlement}</p>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2 py-3">
              <ActionButton action={profile.pricing} />
              <ActionButton action={profile.signOut} />
            </CardFooter>
          </>}
        </Card>
        <SubscriptionCard entitlement={entitlement} />
        {profile && <MetronicEmailPreferences key={profile.id} owner={profile.id} />}
        <div className="grid gap-5 xl:grid-cols-2">
          <FormCard id="password-form" title="Đổi mật khẩu" submit="Đổi mật khẩu và đăng xuất">
            <Field label="Mật khẩu hiện tại" name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} />
            <Field label="Mật khẩu mới" name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          </FormCard>
          <Card>
            <CardHeader><CardTitle>Đơn hàng của bạn</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-sm">Gói trả trước. Hệ thống không tự trừ tiền hoặc gia hạn thanh toán.</p>
              <ul id="my-orders" className="m-0 grid list-none gap-2 p-0">
                {orders.map(order => (
                  <li key={order.code} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <strong>{order.title}</strong><Badge variant="outline">{order.status}</Badge>
                    </div>
                    <p>{order.amount} · {order.code} · {order.created}</p>
                    <div><ActionButton action={order.action} /></div>
                  </li>
                ))}
                {!orders.length && <li className="text-sm">Chưa có đơn hàng.</li>}
              </ul>
            </CardContent>
            <CardFooter className="py-3">
              <Button type="button" variant="outline" className="min-h-11" id="orders-refresh">Cập nhật đơn hàng</Button>
            </CardFooter>
          </Card>
        </div>
      </div>
      <Card>
        <CardContent>
          <details>
            <summary className="min-h-11 cursor-pointer font-medium">Khôi phục mật khẩu bằng mã từ quản trị viên</summary>
            <p className="mb-3 text-sm">Liên hệ quản trị viên để xác minh tài khoản và nhận mã có hiệu lực 30 phút.</p>
            <form id="reset-form" className="grid gap-4 sm:max-w-md">
              <Field label="Email tài khoản" name="email" type="email" required autoComplete="username" />
              <Field label="Mã khôi phục" name="token" type="password" required minLength={64} maxLength={64} autoComplete="off" />
              <Field label="Mật khẩu mới" name="newPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
              <Button type="submit" className="min-h-11 justify-self-start">Đặt lại mật khẩu</Button>
            </form>
          </details>
        </CardContent>
      </Card>
    </section>
  );
}

const pricingQuestions = [
  ['Một lượt nghiên cứu được tính thế nào?',
    'Hạn mức dùng chung cho tìm vấn đề, tạo câu trả lời tổng hợp và tìm trực tiếp. Mỗi lần xử lý mới hợp lệ dùng một lượt. Câu trả lời lấy lại từ cache còn hiệu lực, đọc lịch sử, xem bằng chứng và tìm từ khóa trong Hội thoại không trừ lượt. Tìm trực tiếp rồi tổng hợp có thể dùng hai lượt.',
    'Tổng hợp được hoàn lượt khi chưa gọi AI, chẳng hạn khi thiếu dữ liệu, hoặc khi quá trình chạy bị lỗi. Nếu AI đã xử lý nhưng chưa tìm được phát hiện, lượt vẫn được tính. Tìm trực tiếp được hoàn lượt khi không thu được bài. Tìm vấn đề có kết quả rỗng và tìm trực tiếp có dữ liệu một phần vẫn tính lượt. Tải lại cùng mã yêu cầu được hỗ trợ không trừ thêm.'],
  ['Thời hạn và gia hạn',
    'Kỳ trả phí bắt đầu khi đơn được xác nhận thanh toán. Mua lại cùng gói nối tiếp kỳ. Mỗi kỳ giữ hạn mức riêng, lượt dư không chuyển sang kỳ sau. Có thể đổi gói khi các kỳ đã mua kết thúc. Hạn mức miễn phí đặt lại theo tháng UTC.',
    'Gói được thanh toán trước. Hệ thống kích hoạt quyền sau khi nhận được xác nhận thanh toán.'],
  ['Mã ưu đãi và giá thanh toán',
    'Nhập mã sau khi chọn gói để xem giá gốc, mức giảm và số tiền thanh toán. Mỗi đơn dùng một mã. Mỗi tài khoản dùng mỗi mã một lần. Mã có thời hạn và điều kiện riêng. Đơn giữ ưu đãi tối đa 30 phút và không quá hạn của mã.'],
  ['Dữ liệu và tính năng doanh nghiệp',
    'Nội dung trong thư viện công khai được giữ theo chính sách lưu của server. Nguồn bị gỡ hoặc thay đổi có thể làm kết luận cũ hết hiệu lực. Thu thập theo lịch và phân tích hàng loạt do quản trị vận hành. Nghiên cứu riêng cho doanh nghiệp cần thống nhất phạm vi và kết quả trước khi báo giá.'],
  ['Email thông báo',
    'Trong Tài khoản, xác minh email và chọn các loại thông báo muốn nhận. Gửi email phụ thuộc cấu hình dịch vụ mail. Mở liên kết trong email để kiểm tra kết quả và bằng chứng trong BrandTracker.'],
];

function OrderDetails({ order, status }: { order: CheckoutOrder; status: string }) {
  return (
    <>
      <CardHeader>
        <CardTitle>{order.title}</CardTitle>
        <Badge variant="outline" appearance="outline">{order.status}</Badge>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {order.discount && <Notice>{order.discount}</Notice>}
        {order.gatewayNotice && <Notice>{order.gatewayNotice}</Notice>}
        {(order.bank || order.vnPay) && (
          <div className="grid gap-4 lg:grid-cols-2">
            {order.bank && (
              <Card>
                <CardHeader><CardTitle>Chuyển khoản ngân hàng qua VietQR</CardTitle></CardHeader>
                <CardContent className="grid gap-3">
                  <p>Quét mã VietQR hoặc chuyển đúng số tiền và giữ nguyên nội dung dưới đây.</p>
                  {order.bank.qr && (
                    <img src={order.bank.qr} width={180} height={180} className="max-w-full"
                      alt={`Mã VietQR thanh toán đơn ${order.bank.code}`} loading="lazy" />
                  )}
                  <p className="[overflow-wrap:anywhere]">{order.bank.name}</p>
                  <dl className="grid gap-2">
                    <div><dt>Số tài khoản</dt><dd className="m-0 font-mono font-semibold">{order.bank.account}</dd></div>
                    <div><dt>Nội dung chuyển khoản</dt><dd className="m-0 font-mono font-semibold">{order.bank.code}</dd></div>
                  </dl>
                </CardContent>
                <CardFooter className="flex flex-wrap gap-2 py-3">
                  {order.bank.copyActions.map(action => <ActionButton key={action.title} action={action} />)}
                </CardFooter>
              </Card>
            )}
            {order.vnPay && (
              <Card>
                <CardHeader><CardTitle>Thanh toán qua VNPay Sandbox</CardTitle></CardHeader>
                <CardContent>Thanh toán trên cổng VNPay. Gói sẽ được kích hoạt khi hệ thống xác nhận giao dịch.</CardContent>
                <CardFooter className="py-3"><ActionButton action={order.vnPay} variant="primary" /></CardFooter>
              </Card>
            )}
          </div>
        )}
        <p>{order.note}</p>
        {order.actions && <p id="checkout-status" role="status">{status}</p>}
      </CardContent>
      {order.actions && (
        <CardFooter className="flex flex-wrap gap-2 py-3">
          {order.actions.map(action => <ActionButton key={action.title} action={action} />)}
        </CardFooter>
      )}
    </>
  );
}

function QuoteDetails({ draft }: { draft: QuoteDraft }) {
  return (
    <>
      <CardHeader><CardTitle>{draft.title}</CardTitle></CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <p>{draft.description}</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void draft.refresh(); }}>
          <Field label="Mã ưu đãi (nếu có)" name="discountCode" value={draft.code} maxLength={32} autoComplete="off"
            placeholder="Nhập mã được cấp" disabled={draft.submitting} onChange={event => draft.change(event.currentTarget.value)} />
          <Button type="submit" variant="outline" className="min-h-11" disabled={draft.checking || draft.submitting}>Áp dụng</Button>
        </form>
        <div className="commercial-totals grid gap-1 rounded-lg border border-border p-3" aria-live="polite">
          {draft.totals ? <>
            <p>{draft.totals.list}</p><p>{draft.totals.discount}</p><strong>{draft.totals.amount}</strong>
          </> : <p>{draft.message}</p>}
        </div>
        <p>Mỗi đơn dùng một mã. Giá và điều kiện được kiểm tra lại khi tạo đơn. Lượt ưu đãi chỉ được giữ trong thời hạn thanh toán.</p>
      </CardContent>
      <CardFooter className="py-3"><ActionButton action={draft.confirm} variant="primary" /></CardFooter>
    </>
  );
}

function PricingPage() {
  const { plans, pricingNote, checkout, checkoutStatus, quote } = useSyncExternalStore(subscribe, readSnapshot);
  return (
    <section className="page-view grid min-w-0 gap-5 text-foreground" data-page="pricing" hidden>
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Gói dịch vụ</h1>
        <p className="text-sm">So sánh hạn mức nghiên cứu, thời hạn và phương thức thanh toán.</p>
      </header>
      <div id="pricing-note" role="status">{pricingNote && <Notice>{pricingNote}</Notice>}</div>
      <div id="plan-cards" className="grid min-w-0 gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {plans.map(plan => (
          <Card key={plan.id} className={plan.featured ? 'border-primary bg-card' : undefined}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <Badge variant="outline" appearance="outline">{plan.label}</Badge>
            </CardHeader>
            <CardContent className="grid content-start gap-2">
              <p className="text-2xl font-semibold tracking-tight">{plan.price}</p>
              {plan.term && <p className="text-sm">{plan.term}</p>}
              <p className="text-sm">{plan.description}</p>
              <p className="text-sm font-medium">{plan.quota}</p>
              {plan.note && <p className="text-sm">{plan.note}</p>}
            </CardContent>
            <CardFooter className="py-3">
              <ActionButton action={plan.action} variant={plan.featured ? 'primary' : 'outline'} />
            </CardFooter>
          </Card>
        ))}
      </div>
      <Card id="checkout-detail" className="scroll-mt-20" hidden={!checkout && !quote}>
        {checkout && <OrderDetails order={checkout} status={checkoutStatus} />}
        {quote && <QuoteDetails draft={quote} />}
      </Card>
      <Card>
        <CardHeader><CardTitle>Câu hỏi thường gặp</CardTitle></CardHeader>
        <CardContent className="grid gap-1">
          {pricingQuestions.map(([question, ...paragraphs]) => (
            <details key={question} className="border-b border-border last:border-b-0">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">{question}</summary>
              {paragraphs.map(paragraph => <p key={paragraph} className="pb-3 text-sm">{paragraph}</p>)}
            </details>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}

export function MetronicAccountViews() {
  return <><AccountPage /><PricingPage /></>;
}
