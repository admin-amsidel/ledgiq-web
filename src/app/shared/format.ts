/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Pipe, PipeTransform } from '@angular/core';

const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const INR0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 1234567.5 -> "12,34,567.50" (Indian grouping); empty for null. */
export function money(v: number | null | undefined): string {
  return v == null ? '' : INR.format(v);
}

/** Short amounts for tiles: 42,80,000 -> "₹42.8 L", 1,20,00,000 -> "₹1.2 Cr". */
export function shortMoney(v: number | null | undefined): string {
  if (v == null) return '';
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(a >= 1e8 ? 0 : 1)} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(a >= 1e6 ? 1 : 2)} L`;
  return `${sign}₹${INR0.format(a)}`;
}

/** A balance with its side: 1500 -> "1,500.00 Dr", -200 -> "200.00 Cr". */
export function drCr(v: number | null | undefined): string {
  if (v == null || v === 0) return v === 0 ? '0.00' : '';
  return `${INR.format(Math.abs(v))} ${v > 0 ? 'Dr' : 'Cr'}`;
}

/** Local date as YYYY-MM-DD (never shifted by the time zone, unlike toISOString). */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function today(): string {
  return isoDate(new Date());
}

/** The first day of the financial year a date falls in (April by default). */
export function fyStart(on = new Date(), startMonth = 4): string {
  const y = on.getMonth() + 1 >= startMonth ? on.getFullYear() : on.getFullYear() - 1;
  return `${y}-${String(startMonth).padStart(2, '0')}-01`;
}

export function monthStart(on = new Date()): string {
  return isoDate(new Date(on.getFullYear(), on.getMonth(), 1));
}

/** "2026-05-10" -> "10 May 2026". */
export function showDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return money(v);
  }
}

@Pipe({ name: 'drcr' })
export class DrCrPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return drCr(v);
  }
}

@Pipe({ name: 'day' })
export class DayPipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    return showDate(v);
  }
}

/** "30-11-2026": an ISO date (default today) as it goes into a file name. */
export const fileDate = (iso?: string | null) => (iso || today()).slice(0, 10).split('-').reverse().join('-');

/** The active company's code (e.g. HQ), put in front of every saved file's name; kept up to date by CompanyService. */
let fileBrandCode = '';
export function setFileBrand(code?: string | null): void {
  fileBrandCode = (code ?? '').trim();
}

/**
 * A file name with the company code and the date: "HQ Quotation QTN-3 sam 30-11-2026". The active company's code goes
 * in front (unless the name already starts with it); ISO dates in it become dd-mm-yyyy, and a name with no date gets
 * today's appended.
 * Characters Windows does not allow in file names (/ \ : * ? " < > |) become "-".
 */
export function datedName(name: string): string {
  let n = name.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1');
  if (!/\d{2}-\d{2}-\d{4}/.test(n)) n = `${n} ${fileDate()}`;
  const code = fileBrandCode.toLowerCase(), lower = n.toLowerCase();
  const hasCode = lower.startsWith(code) && !/[a-z0-9]/.test(lower.charAt(code.length));
  if (code && !hasCode) n = `${fileBrandCode} ${n}`;
  return n.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
}

/**
 * The browser's print dialog. "Save as PDF" there names the file after the page title, so the title is set to the
 * given name (with its date, see datedName) while the dialog is open, then put back.
 */
export function printAs(name: string): void {
  const before = document.title;
  document.title = datedName(name);
  const restore = () => {
    document.title = before;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  setTimeout(restore, 1000);
}

/** Saves a table as a CSV file Excel opens (UTF-8 with BOM, so ₹ and names show right). Its name gets the date. */
export function downloadCsv(name: string, header: string[], rows: (string | number | null | undefined)[][]): void {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${datedName(name.replace(/\.csv$/i, ''))}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
