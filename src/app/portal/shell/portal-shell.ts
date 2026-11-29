/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, ViewEncapsulation } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DrawerModule } from 'primeng/drawer';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { CREDITS } from '../../shared/credits';
import { AuthService } from '../auth.service';
import { applyBrandPalette } from '../brand-palette';
import { BusyService } from '../busy';
import { CompanyService } from '../company.service';
import { MenuNode, ROLE_LABELS } from '../models';
import { PortalStyles } from '../portal-styles';
import { ShortcutsService } from '../shortcuts.service';
import { CommandBar } from './command-bar';

const SIDEBAR_KEY = 'ledgiq.sidebar';

/**
 * Frame around every page: the top bar (Ledgiq, the company being worked in, search, account) and the left menu,
 * built from the menus the person may open, each with its shortcut key; on phones and tablets the same menu slides
 * out from the ☰ button. Hosts the toast, confirm dialog, command bar (Ctrl+K) and shortcut list (F1).
 * Switching company re-opens the current page, so it shows that company's data.
 */
@Component({
  selector: 'app-portal-shell',
  imports: [RouterOutlet, RouterLink, NgTemplateOutlet, FormsModule, ButtonModule, DrawerModule, MenuModule, SelectModule,
    ToastModule, TooltipModule, ConfirmDialogModule, PortalStyles, CommandBar],
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-portal-styles />
    <header class="p-top">
      <p-button styleClass="p-burger" icon="pi pi-bars" [text]="true" [rounded]="true" ariaLabel="Open menu" (onClick)="drawerOpen.set(true)" />
      <p-button styleClass="p-collapse" [icon]="collapsed() ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'" [text]="true"
                [rounded]="true" [ariaLabel]="collapsed() ? 'Expand menu' : 'Shrink menu'" (onClick)="toggleCollapsed()" />
      <a class="p-mark" routerLink="/portal/home">
        <img src="brand/ledgiq-mark.png" alt="" width="26" height="31" />
        <span>Ledgiq</span>
      </a>
      @if (company.companies().length) {
        <p-select class="p-company" [options]="companyOptions()" optionLabel="label" optionValue="id" [ngModel]="company.activeId()"
                  (ngModelChange)="switchCompany($event)" ariaLabel="Company" [filter]="company.companies().length > 6"
                  appendTo="body" [disabled]="company.companies().length < 2" />
      }
      <button type="button" class="p-search" (click)="keys.paletteOpen.set(true)" aria-label="Search and jump (Ctrl+K)">
        <i class="pi pi-search" aria-hidden="true"></i><span>Search or jump to…</span><kbd>Ctrl K</kbd>
      </button>
      <p-button styleClass="p-help" icon="pi pi-question-circle" [text]="true" [rounded]="true" ariaLabel="Keyboard shortcuts (F1)"
                pTooltip="Keyboard shortcuts (F1)" tooltipPosition="bottom" (onClick)="keys.helpOpen.set(true)" />
      @if (auth.user(); as me) {
        <button type="button" class="p-me" aria-haspopup="menu" [attr.aria-label]="'Account menu for ' + me.name" (click)="accountMenu.toggle($event)">
          <span class="p-avatar" aria-hidden="true">{{ initials() }}</span>
          <span class="p-me__text"><b>{{ me.name }}</b><small>{{ roleLabels[me.role] }}{{ me.brandCode ? ' · ' + me.brandCode : '' }}</small></span>
          <i class="pi pi-angle-down p-me__caret" aria-hidden="true"></i>
        </button>
        <p-menu #accountMenu [model]="accountItems" [popup]="true" appendTo="body" />
      }
    </header>

    <div class="p-layout">
      <aside class="p-side" [class.mini]="collapsed()" aria-label="Menu">
        <ng-container *ngTemplateOutlet="tree; context: { mini: collapsed(), drawer: false }" />
      </aside>
      <main class="p-main" [attr.aria-busy]="busy.active()">
        @if (auth.accessDenied(); as message) {
          <section class="p-card denied" role="alert">
            <i class="pi pi-lock" aria-hidden="true"></i>
            <h1>No permission granted</h1>
            <p>{{ message }}</p>
            <div class="p-actions">
              <p-button label="Try again" icon="pi pi-refresh" [outlined]="true" (onClick)="auth.reloadAccess().subscribe()" />
              <p-button label="Sign out" icon="pi pi-sign-out" severity="secondary" (onClick)="auth.logout()" />
            </div>
          </section>
        } @else if (ready()) {
          <!-- one outlet per company: switching company opens the page afresh with that company's data -->
          @for (id of [company.activeId()]; track id) { <router-outlet /> }
        }
      </main>
    </div>

    @if (auth.user(); as me) {
      <p-drawer appendTo="body" [visible]="drawerOpen()" (visibleChange)="drawerOpen.set($event)" position="left" styleClass="p-menu-drawer"
                [modal]="true" [blockScroll]="true">
        <ng-template #header>
          <div class="dr-me">
            <span class="p-avatar" aria-hidden="true">{{ initials() }}</span>
            <span><b>{{ me.name }}</b><small>{{ roleLabels[me.role] }}</small></span>
          </div>
        </ng-template>
        <ng-container *ngTemplateOutlet="tree; context: { mini: false, drawer: true }" />
        <ng-template #footer>
          <div class="dr-foot">
            <p-button label="Change PIN" icon="pi pi-key" [text]="true" severity="secondary" routerLink="/portal/change-pin" (onClick)="drawerOpen.set(false)" />
            <p-button label="Sign out" icon="pi pi-sign-out" [outlined]="true" severity="secondary" (onClick)="drawerOpen.set(false); auth.logout()" />
          </div>
        </ng-template>
      </p-drawer>
    }

    <ng-template #tree let-mini="mini" let-drawer="drawer">
      <nav class="nav" [class.nav--mini]="mini">
        @for (entry of menus(); track entry.code) {
          @if (entry.path) {
            <a class="nav__item" [routerLink]="entry.path" [class.is-active]="isActive(entry)" [attr.aria-current]="isActive(entry) ? 'page' : null"
               [pTooltip]="mini ? entry.name + (entry.shortcut ? ' (' + entry.shortcut + ')' : '') : ''" tooltipPosition="right"
               (click)="drawer && drawerOpen.set(false)">
              <i [class]="'pi ' + entry.icon" aria-hidden="true"></i><span class="nav__label">{{ entry.name }}</span>
              @if (entry.shortcut && !mini) { <kbd class="nav__key">{{ entry.shortcut }}</kbd> }
            </a>
          } @else if (mini) {
            <button type="button" class="nav__item" [class.is-active]="groupActive(entry)" [pTooltip]="entry.name" tooltipPosition="right"
                    [attr.aria-label]="entry.name" aria-haspopup="menu" (click)="openGroupMenu($event, entry, groupMenu)">
              <i [class]="'pi ' + entry.icon" aria-hidden="true"></i>
            </button>
          } @else {
            <button type="button" class="nav__item nav__group" [class.has-active]="groupActive(entry)" [attr.aria-expanded]="isOpen(entry)"
                    (click)="toggleGroup(entry)">
              <i [class]="'pi ' + entry.icon" aria-hidden="true"></i><span class="nav__label">{{ entry.name }}</span>
              <i class="pi pi-chevron-down nav__chev" [class.open]="isOpen(entry)" aria-hidden="true"></i>
            </button>
            @if (isOpen(entry)) {
              <div class="nav__sub">
                @for (child of pagesOf(entry); track child.code) {
                  <a class="nav__item nav__child" [routerLink]="child.path" [class.is-active]="isActive(child)"
                     [attr.aria-current]="isActive(child) ? 'page' : null" [title]="child.description" (click)="drawer && drawerOpen.set(false)">
                    <i [class]="'pi ' + child.icon" aria-hidden="true"></i><span class="nav__label">{{ child.name }}</span>
                    @if (child.shortcut) { <kbd class="nav__key">{{ child.shortcut }}</kbd> }
                  </a>
                }
              </div>
            }
          }
        }
      </nav>
      @if (!mini) {
        <button type="button" class="nav__tip" (click)="keys.helpOpen.set(true)"><i class="pi pi-bolt" aria-hidden="true"></i>
          Press <kbd>F1</kbd> for all shortcuts</button>
        <p class="p-credit">{{ credits.copyright }}<br />{{ credits.line }}</p>
      }
    </ng-template>
    <p-menu #groupMenu [model]="groupItems()" [popup]="true" appendTo="body" />

    <app-command-bar />
    <p-toast position="top-right" [breakpoints]="{ '760px': { width: 'calc(100vw - 24px)', right: '12px', left: '12px' } }" />
    <p-confirmdialog [style]="{ width: '440px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }" />
  `,
  styles: `
    app-portal-shell { display: block; min-height: 100dvh; position: relative; isolation: isolate; background: var(--soft); }
    app-portal-shell::before {
      content: ''; position: fixed; inset: 0; z-index: -1; pointer-events: none;
      background:
        radial-gradient(60% 55% at 0% 0%, var(--accent-soft) 0 38%, transparent 38.5%),
        radial-gradient(85% 75% at 0% 0%, var(--accent-soft) 0 48%, transparent 48.5%),
        radial-gradient(55% 60% at 100% 0%, var(--accent-soft) 0 34%, transparent 34.5%),
        radial-gradient(80% 85% at 100% 0%, var(--accent-softer) 0 46%, transparent 46.5%),
        linear-gradient(180deg, var(--accent-softer) 0%, var(--soft) 100%);
    }
    .p-top {
      position: sticky; top: 0; z-index: 30; height: 60px; padding: 0 16px 0 12px; display: flex; align-items: center; gap: 8px;
      color: var(--ink); background: rgba(255,255,255,.92); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--line); box-shadow: 0 2px 12px rgba(23,59,99,.06);
    }
    .p-top::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px;
      background: var(--top-strip, linear-gradient(90deg, var(--brass), var(--gold-hi) 60%, transparent)); }
    .p-top .p-burger, .p-top .p-collapse, .p-top .p-help { color: var(--pine); }
    .p-top .p-burger { display: none; }
    .p-mark { display: flex; align-items: center; gap: 10px; color: var(--pine); text-decoration: none; padding-left: 4px; }
    .p-mark span { font-weight: 700; font-size: 1rem; letter-spacing: .16em; text-transform: uppercase; }
    .p-company { margin-left: 18px; min-width: 200px; max-width: 280px; }
    .p-search { margin-left: auto; display: flex; align-items: center; gap: 10px; min-width: 260px; padding: 7px 10px 7px 14px; border-radius: 10px;
      border: 1px solid var(--line); background: var(--accent-softer); color: var(--muted); font: 500 .88rem var(--body); cursor: pointer; }
    .p-search:hover { border-color: var(--accent-line); color: var(--brass-dark); }
    .p-search span { flex: 1; text-align: left; }
    kbd { font: 600 .68rem/1 var(--body); padding: 3px 6px; border-radius: 5px; border: 1px solid var(--line); background: #fff;
      color: var(--pine); white-space: nowrap; }
    .p-me { display: flex; align-items: center; gap: 10px; color: inherit; cursor: pointer; text-align: left; background: none; border: 0;
      padding: 4px 8px 4px 4px; border-radius: 40px; font: inherit; }
    .p-me:hover { background: var(--accent-soft); }
    .p-avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--brass); color: #fff;
      font: 700 .8rem var(--body); flex: none; }
    .p-me__text { display: grid; line-height: 1.2; }
    .p-me__text b { font-size: .88rem; font-weight: 600; }
    .p-me__text small { font-size: .75rem; color: var(--muted); }
    .p-me__caret { font-size: .8rem; color: var(--muted); }
    .p-layout { display: flex; align-items: flex-start; }
    .p-layout > .p-main { flex: 1 1 auto; min-width: 0; }
    .denied { max-width: 560px; margin: 40px auto; text-align: center; display: grid; justify-items: center; gap: 6px; }
    .denied > i { font-size: 2rem; color: var(--brass-dark); }
    .denied .p-actions { justify-content: center; }
    .p-side { position: sticky; top: 60px; flex: none; width: 260px; height: calc(100dvh - 60px); overflow-y: auto; padding: 14px 10px;
      background: rgba(255,255,255,.88); border-right: 1px solid var(--line); transition: width .2s ease; display: flex; flex-direction: column; }
    .p-side.mini { width: 68px; }
    .p-credit { margin: 12px 0 0; padding: 0 12px 4px; color: var(--muted); font-size: .7rem; line-height: 1.5; }
    /* minmax(0, 1fr): one long menu name must not widen the whole menu past the sidebar */
    .nav, .nav__sub { grid-template-columns: minmax(0, 1fr); }
    .nav { display: grid; gap: 2px; }
    .nav__item { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 40px; padding: 8px 10px; border: 0; border-radius: 8px;
      background: none; cursor: pointer; position: relative; font: 500 .9rem/1.2 var(--body); color: var(--ink); text-decoration: none; text-align: left; }
    .nav__item > .pi:first-child { width: 20px; text-align: center; color: var(--brass-dark); font-size: 1rem; flex: none; }
    .nav__item:hover { background: var(--accent-softer); }
    .nav__item:focus-visible { outline: 2px solid var(--brass); outline-offset: -2px; }
    .nav__item.is-active { background: var(--accent-soft); color: var(--brass-dark); font-weight: 600; }
    .nav__item.is-active::before { content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; border-radius: 3px; background: var(--brass); }
    .nav__group.has-active { font-weight: 600; }
    .nav__label { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav__key { flex: none; font-size: .62rem; padding: 2px 5px; color: var(--muted); background: var(--soft); }
    .nav__chev { font-size: .72rem; color: var(--muted); transition: transform .2s; }
    .nav__chev.open { transform: rotate(180deg); }
    .nav__sub { display: grid; gap: 2px; margin: 2px 0 6px 21px; padding-left: 8px; border-left: 1px solid var(--line); }
    .nav__child { min-height: 36px; padding: 7px 8px; font-size: .86rem; }
    .nav--mini .nav__item { justify-content: center; padding: 10px 0; }
    .nav--mini .nav__label { display: none; }
    .nav__tip { margin: auto 0 0; padding: 10px 12px; display: flex; gap: 8px; align-items: center; border: 1px dashed var(--accent-line);
      border-radius: 10px; background: var(--accent-softer); color: var(--muted); font: 500 .78rem var(--body); cursor: pointer; }
    .nav__tip i { color: var(--accent2); }
    .p-menu-drawer { width: min(300px, 86vw); }
    .dr-me { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .dr-me span:last-child { display: grid; line-height: 1.25; }
    .dr-me small { font-size: .78rem; color: var(--muted); }
    .dr-foot { display: flex; justify-content: space-between; gap: 8px; }
    @media (max-width: 1180px) { .p-search span, .p-search kbd { display: none; } .p-search { min-width: 0; } }
    @media (max-width: 1024px) {
      .p-side, .p-top .p-collapse { display: none; }
      .p-top .p-burger { display: inline-flex; }
      .p-me__text, .p-me__caret, .p-top .p-help { display: none; }
      .p-company { margin-left: 8px; min-width: 0; max-width: 46vw; }
    }
    @media (max-width: 480px) { .p-mark span { display: none; } }
  `,
})
export class PortalShell {
  protected readonly auth = inject(AuthService);
  protected readonly company = inject(CompanyService);
  protected readonly keys = inject(ShortcutsService);
  protected readonly busy = inject(BusyService);
  private readonly router = inject(Router);
  protected readonly credits = CREDITS;
  protected readonly roleLabels = ROLE_LABELS;

  protected readonly drawerOpen = signal(false);
  protected readonly collapsed = signal(readCollapsed());
  protected readonly ready = signal(false);
  protected readonly groupItems = signal<MenuItem[]>([]);
  private readonly openGroups = signal<ReadonlySet<string>>(new Set());
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });

  protected readonly menus = computed(() => this.auth.access()?.menus ?? []);
  protected readonly companyOptions = computed(() =>
    this.company.companies().filter((c) => c.active).map((c) => ({ id: c.id, label: `${c.name} (${c.code})` })));
  protected readonly initials = computed(() =>
    (this.auth.user()?.name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''));

  protected readonly accountItems: MenuItem[] = [
    { label: 'Keyboard shortcuts', icon: 'pi pi-question-circle', command: () => this.keys.helpOpen.set(true) },
    { label: 'Change PIN', icon: 'pi pi-key', routerLink: '/portal/change-pin' },
    { separator: true },
    { label: 'Sign out', icon: 'pi pi-sign-out', command: () => this.auth.logout() },
  ];

  constructor() {
    const owner = inject(DestroyRef);
    this.keys.listen(owner);
    owner.onDestroy(() => applyBrandPalette(null));
    // the company's colours, as on the Company Portal
    effect(() => applyBrandPalette(this.company.active()?.colorPalette));
    // the groups holding the open page start open
    effect(() => {
      const open = new Set(this.openGroups());
      this.menus().forEach((g) => this.groupActive(g) && open.add(g.code));
      if (open.size !== this.openGroups().size) this.openGroups.set(open);
    });
    if (this.auth.user()?.mustChangePin) {
      this.ready.set(true);
      return;
    }
    this.auth.ensureAccess().subscribe({ error: () => this.ready.set(true) });
    this.company.load(this.auth.user()?.brandId).subscribe({ next: () => this.ready.set(true), error: () => this.ready.set(true) });
  }

  protected switchCompany(id: number): void {
    this.company.select(id);
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
    try { localStorage.setItem(SIDEBAR_KEY, this.collapsed() ? 'mini' : 'full'); } catch { /* not remembered */ }
  }

  protected pagesOf(group: MenuNode): MenuNode[] {
    return (group.children ?? []).filter((c) => !!c.path);
  }

  protected isActive(m: MenuNode): boolean {
    const path = this.url().split(/[?#]/)[0];
    if (!m.path) return false;
    if (m.path === '/portal/vouchers') return path === m.path || /^\/portal\/vouchers\/\d+/.test(path);
    return path === m.path || path.startsWith(m.path + '/');
  }

  protected groupActive(g: MenuNode): boolean {
    return this.pagesOf(g).some((c) => this.isActive(c));
  }

  protected isOpen(g: MenuNode): boolean {
    return this.openGroups().has(g.code);
  }

  protected toggleGroup(g: MenuNode): void {
    const open = new Set(this.openGroups());
    if (open.has(g.code)) open.delete(g.code);
    else open.add(g.code);
    this.openGroups.set(open);
  }

  protected openGroupMenu(event: Event, g: MenuNode, menu: { toggle: (e: Event) => void }): void {
    this.groupItems.set(this.pagesOf(g).map((c) => ({ label: c.name, icon: 'pi ' + c.icon, routerLink: c.path })));
    menu.toggle(event);
  }
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'mini';
  } catch {
    return false;
  }
}
