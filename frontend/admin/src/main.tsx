import React, { Component, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import './shell/v95-demo10-scoped.css';
import './shell/admin-tailwind-utilities.css';
import './shell/metronic-admin-shell.css';
import { AdminShell } from './shell/AdminShell';
import { RecordTable } from './records/RecordTable';
import { ConfigurationCenter } from './configuration/ConfigurationCenter';
import type { ConfigurationCenterProps } from './configuration/configuration-contracts';
import { RecoveryOperations } from './collection/RecoveryOperations';
import type { RecoveryOperationsProps } from './collection/recovery-contracts';
import { CrawlVaultCenter, type CrawlVaultCenterProps } from './collection/CrawlVaultCenter';
import type { AdminShellProps, RecordTableProps } from './records/contracts';

function ensureKeenicons(): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector('link[data-v95-keenicons]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/admin-v95/keenicons/keenicons-scoped.css?v=20261128-metronic95-v2';
  link.dataset.v95Keenicons = '';
  link.onload = () => {
    document.documentElement.dataset.v95Icons = 'ready';
  };
  document.head.append(link);
}

ensureKeenicons();

const tables = new Map<HTMLElement, Root>();

class AdminBoundary extends Component<
  { children: ReactNode; onExit: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <section role="alert" className="kt-card p-6 m-4">
        <p className="text-sm font-medium text-foreground mb-3">
          Chưa mở được giao diện quản trị. Hãy tải lại trang để thử lại.
        </p>
        <button type="button" className="kt-btn kt-btn-primary" onClick={this.props.onExit}>
          Về không gian thương hiệu
        </button>
      </section>
    ) : (
      this.props.children
    );
  }
}

const api = Object.freeze({
  version: '20261128-metronic95-demo10-v2',
  createConfigurationCenter(host: HTMLElement, props: ConfigurationCenterProps) {
    ensureKeenicons();
    const root = createRoot(host);
    let disposed = false;
    const update = (next: ConfigurationCenterProps) => {
      if (!disposed) flushSync(() => root.render(<ConfigurationCenter {...next} />));
    };
    update(props);
    return {
      update,
      dispose() {
        if (disposed) return;
        disposed = true;
        flushSync(() => root.unmount());
      },
    };
  },
  createRecoveryOperations(host: HTMLElement, props: RecoveryOperationsProps) {
    ensureKeenicons();
    const root = createRoot(host);
    let disposed = false;
    const update = (next: RecoveryOperationsProps) => {
      if (!disposed) flushSync(() => root.render(<RecoveryOperations {...next} />));
    };
    update(props);
    return {
      update,
      dispose() {
        if (disposed) return;
        disposed = true;
        flushSync(() => root.unmount());
      },
    };
  },
  createCrawlVaultCenter(host: HTMLElement, props: CrawlVaultCenterProps) {
    ensureKeenicons();
    const root = createRoot(host);
    let disposed = false;
    const update = (next: CrawlVaultCenterProps) => {
      if (!disposed) flushSync(() => root.render(<CrawlVaultCenter {...next} />));
    };
    update(props);
    return {
      update,
      dispose() {
        if (disposed) return;
        disposed = true;
        flushSync(() => root.unmount());
      },
    };
  },
  createShell(host: HTMLElement, props: AdminShellProps) {
    ensureKeenicons();
    const root = createRoot(host);
    let disposed = false;
    const update = (next: AdminShellProps) => {
      if (!disposed)
        flushSync(() =>
          root.render(
            <AdminBoundary onExit={next.onWorkspace}>
              <AdminShell {...next} />
            </AdminBoundary>,
          ),
        );
    };
    update(props);
    return {
      update,
      dispose() {
        if (disposed) return;
        disposed = true;
        flushSync(() => root.unmount());
      },
    };
  },
  clearTable(host: HTMLElement) {
    const root = tables.get(host);
    if (root) {
      tables.delete(host);
      flushSync(() => root.unmount());
    }
  },
  renderTable(host: HTMLElement, props: RecordTableProps) {
    ensureKeenicons();
    api.clearTable(host);
    host.replaceChildren();
    const root = createRoot(host);
    tables.set(host, root);
    flushSync(() => root.render(<RecordTable {...props} />));
  },
  disposeRecords() {
    for (const host of [...tables.keys()]) api.clearTable(host);
  },
});

Object.assign(window, { BrandTrackerAdminUi: api });
