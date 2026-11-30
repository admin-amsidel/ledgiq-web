/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { setFileBrand } from '../shared/format';
import { Brand } from './models';
import { API_BASE } from './portal.config';

const ACTIVE_KEY = 'ledgiq.company';

/**
 * The companies (brands) the person works in and the one they are working in now. Every backend call carries it as
 * X-Brand-Id (auth.interceptor.ts); switching it reloads the page's data. Remembered in this browser.
 */
@Injectable({ providedIn: 'root' })
export class CompanyService {
  private readonly http = inject(HttpClient);

  readonly companies = signal<Brand[]>([]);
  readonly activeId = signal<number | null>(readActive());
  readonly active = computed(() => this.companies().find((c) => c.id === this.activeId()) ?? null);
  /** The active company's logo (a data URL) for printed invoices and quotations; null when it has none. */
  readonly logo = signal<string | null>(null);
  /** Logos fetched so far, by company id and logo version. */
  private readonly logos = new Map<string, string | null>();

  constructor() {
    // saved files (PDF prints, CSV exports) are named with the active company's code
    effect(() => setFileBrand(this.active()?.code));
    effect(() => {
      const c = this.active();
      const key = c?.logoUpdatedAt ? `${c.id}@${c.logoUpdatedAt}` : null;
      if (!c || !key) return this.logo.set(null);
      if (this.logos.has(key)) return this.logo.set(this.logos.get(key) ?? null);
      this.logo.set(null);
      this.http.get<{ dataUrl: string | null }>(`${API_BASE}/api/brands/${c.id}/logo`).subscribe({
        next: (r) => {
          this.logos.set(key, r.dataUrl);
          if (this.active()?.id === c.id) this.logo.set(r.dataUrl);
        },
        error: () => this.logo.set(null),
      });
    });
  }

  load(preferred?: number | null): Observable<Brand[]> {
    return this.http.get<Brand[]>(`${API_BASE}/api/brands`).pipe(
      tap((list) => {
        this.companies.set(list);
        const usable = list.filter((c) => c.active);
        const keep = usable.find((c) => c.id === this.activeId()) ?? usable.find((c) => c.id === preferred) ?? usable[0];
        this.select(keep?.id ?? null);
      }),
    );
  }

  select(id: number | null): void {
    this.activeId.set(id);
    try {
      if (id) localStorage.setItem(ACTIVE_KEY, String(id));
      else localStorage.removeItem(ACTIVE_KEY);
    } catch { /* private window: not remembered */ }
  }

  /** A company was added or changed on the Companies page. */
  replace(b: Brand): void {
    const list = this.companies();
    this.companies.set(list.some((c) => c.id === b.id) ? list.map((c) => (c.id === b.id ? b : c)) : [...list, b]);
  }
}

function readActive(): number | null {
  try {
    const v = localStorage.getItem(ACTIVE_KEY);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}
