/**
 * Utility per la stampa diretta compatibile con Browser Desktop/Mobile, PWA, standalone HTML e APK Android.
 * - Su Capacitor APK nativo invoca direttamente Android PrintManager (MyFinanceAndroidPrint / AndroidPrintPlugin).
 * - Su Browser/PWA/standalone monta il foglio A4 (#myfinance-print-sheet) e chiama window.print() sincronicamente.
 * - Se l'anteprima iframe o una WebView Android senza PrintManager ignora window.print(), apre una scheda dedicata
 *   o l'Anteprima di Stampa A4 in-app invece di scaricare file silenziosamente.
 */

import { Capacitor } from '@capacitor/core';
import { exportFileToDevice, isCapacitorNative } from './deviceStorage';
import { getTodayIsoDate } from './recurringScheduler';

interface AndroidPrintBridge {
  printHtml?: (html: string, jobName: string) => void;
  printCurrentPage?: (jobName: string) => void;
}

interface CapacitorAndroidPrintPlugin {
  printHtml?: (options: { html: string; jobName: string }) => Promise<{ started?: boolean }>;
  printCurrentPage?: (options: { jobName: string }) => Promise<{ started?: boolean }>;
}

declare global {
  interface Window {
    MyFinanceAndroidPrint?: AndroidPrintBridge;
  }
}

export interface PrintDocumentOptions {
  title: string;
  subtitle?: string;
  contentHtml: string;
  language?: 'it' | 'de' | 'en';
  onFallback?: (reason: string) => void;
}

export interface PrintPreviewEventDetail {
  title: string;
  fullHtml: string;
  bodyFragmentHtml: string;
  language: 'it' | 'de' | 'en';
  onDownloadPdf?: (reason: string) => void;
}

export const PRINT_EVENT_NAME = 'myfinance:open-print-preview';

const PRINT_SHEET_ID = 'myfinance-print-sheet';
const PRINT_STYLE_ID = 'myfinance-print-sheet-style';
const PRINTING_DOC_CLASS = 'myfinance-printing-document';

let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function getCapacitorAndroidPrintPlugin(): CapacitorAndroidPrintPlugin | undefined {
  try {
    const plugins = (Capacitor as unknown as { Plugins?: Record<string, unknown> }).Plugins;
    return plugins?.AndroidPrint as CapacitorAndroidPrintPlugin | undefined;
  } catch {
    return undefined;
  }
}

export function hasNativeAndroidPrintBridge(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.MyFinanceAndroidPrint?.printCurrentPage || window.MyFinanceAndroidPrint?.printHtml) {
    return true;
  }
  const capPrintPlugin = getCapacitorAndroidPrintPlugin();
  return isCapacitorNative() && Boolean(capPrintPlugin?.printCurrentPage || capPrintPlugin?.printHtml);
}

export async function tryNativeAndroidPrintHtml(fullHtml: string, title: string): Promise<boolean> {
  const capPrintPlugin = getCapacitorAndroidPrintPlugin();
  if (isCapacitorNative() && capPrintPlugin?.printHtml) {
    try {
      await capPrintPlugin.printHtml({ html: fullHtml, jobName: title || 'MyFinance Pro' });
      return true;
    } catch {
      // Fallback to JavascriptInterface
    }
  }
  const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;
  if (androidPrint?.printHtml) {
    try {
      androidPrint.printHtml(fullHtml, title || 'MyFinance Pro');
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isAndroidWebViewEnvironment(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /;\s*wv\)/i.test(navigator.userAgent);
}

function cleanupPrintSheet(): void {
  if (cleanupTimer !== null) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  if (typeof document === 'undefined') return;
  document.documentElement.classList.remove(PRINTING_DOC_CLASS);
  const existingSheet = document.getElementById(PRINT_SHEET_ID);
  if (existingSheet?.parentNode) {
    existingSheet.parentNode.removeChild(existingSheet);
  }
  const existingStyle = document.getElementById(PRINT_STYLE_ID);
  if (existingStyle?.parentNode) {
    existingStyle.parentNode.removeChild(existingStyle);
  }
}

function buildScopedSheetCss(): string {
  return `
    @media screen {
      #${PRINT_SHEET_ID} {
        display: none !important;
      }
    }
    @media print {
      html.${PRINTING_DOC_CLASS},
      html.${PRINTING_DOC_CLASS} body {
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0 !important;
        padding: 0 !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
        color-scheme: light !important;
      }
      html.${PRINTING_DOC_CLASS} #root {
        display: none !important;
      }
      html.${PRINTING_DOC_CLASS} #${PRINT_SHEET_ID} {
        display: block !important;
        width: 100% !important;
        margin: 0 !important;
      }
      #myfinance-print-sheet * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #myfinance-print-sheet {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff !important;
        color: #0f172a !important;
        padding: 4px 2px;
        font-size: 10.5pt;
        line-height: 1.4;
      }
      #myfinance-print-sheet .header-banner {
        border-bottom: 2px solid #4f46e5;
        padding-bottom: 10px;
        margin-bottom: 16px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
      }
      #myfinance-print-sheet .brand {
        font-size: 19pt;
        font-weight: 800;
        color: #1e1b4b;
        letter-spacing: -0.5px;
      }
      #myfinance-print-sheet .brand span {
        color: #4f46e5;
        font-size: 10.5pt;
        background: #e0e7ff;
        padding: 2px 6px;
        border-radius: 4px;
        margin-left: 6px;
        font-weight: 700;
      }
      #myfinance-print-sheet .subtitle {
        font-size: 10.5pt;
        color: #475569;
        margin-top: 3px;
      }
      #myfinance-print-sheet .meta-info {
        text-align: right;
        font-size: 8.5pt;
        color: #64748b;
      }
      #myfinance-print-sheet .summary-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
        margin-bottom: 18px;
      }
      #myfinance-print-sheet .summary-card {
        border: 1px solid #cbd5e1;
        background: #f8fafc !important;
        border-radius: 8px;
        padding: 9px 12px;
      }
      #myfinance-print-sheet .summary-title {
        font-size: 8pt;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        color: #475569;
        font-weight: 700;
        margin-bottom: 4px;
      }
      #myfinance-print-sheet .summary-value {
        font-size: 13pt;
        font-weight: 800;
        color: #0f172a;
      }
      #myfinance-print-sheet .text-emerald { color: #059669 !important; }
      #myfinance-print-sheet .text-rose { color: #dc2626 !important; }
      #myfinance-print-sheet .text-indigo { color: #4f46e5 !important; }
      #myfinance-print-sheet table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 8px;
        font-size: 9.2pt;
      }
      #myfinance-print-sheet th {
        background-color: #f1f5f9 !important;
        color: #334155 !important;
        text-align: left;
        padding: 7px 9px;
        font-weight: 700;
        border-bottom: 2px solid #cbd5e1;
        font-size: 8pt;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }
      #myfinance-print-sheet td {
        padding: 6px 9px;
        border-bottom: 1px solid #e2e8f0;
        color: #1e293b !important;
      }
      #myfinance-print-sheet tr:nth-child(even) td {
        background-color: #f8fafc !important;
      }
      #myfinance-print-sheet .text-right { text-align: right; }
      #myfinance-print-sheet .text-center { text-align: center; }
      #myfinance-print-sheet .font-bold { font-weight: 700; }
      #myfinance-print-sheet .badge {
        display: inline-block;
        font-size: 7.5pt;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 4px;
        background: #f1f5f9 !important;
        color: #334155 !important;
      }
      #myfinance-print-sheet h2 {
        font-size: 11.5pt;
        font-weight: 800;
        color: #1e1b4b;
        margin: 0 0 5px 0;
      }
      #myfinance-print-sheet h3 {
        font-size: 10.5pt;
        font-weight: 700;
        color: #1e293b;
      }
      #myfinance-print-sheet p {
        margin: 0 0 6px 0;
        color: #1e293b;
        font-size: 9.5pt;
      }
      #myfinance-print-sheet p:last-child {
        margin-bottom: 0;
      }
      #myfinance-print-sheet ul {
        margin: 4px 0 6px 0;
        padding-left: 18px;
        color: #1e293b;
        font-size: 9.2pt;
      }
      #myfinance-print-sheet li {
        margin-bottom: 3px;
      }
      #myfinance-print-sheet .policy-meta {
        background: #f8fafc !important;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 8px 12px;
        margin-bottom: 12px;
        font-size: 9.2pt;
        color: #334155;
      }
      #myfinance-print-sheet .policy-section {
        border: 1px solid #e2e8f0;
        background: #ffffff !important;
        border-radius: 8px;
        padding: 9px 12px;
        margin-bottom: 9px;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      #myfinance-print-sheet .footer {
        margin-top: 18px;
        padding-top: 8px;
        border-top: 1px solid #e2e8f0;
        font-size: 8pt;
        color: #64748b;
        display: flex;
        justify-content: space-between;
      }
    }
  `;
}

function buildStandaloneFullHtml(
  title: string,
  bodyFragmentHtml: string,
  language: 'it' | 'de' | 'en',
  includePrintToolbar = false
): string {
  const printBtnLabel =
    language === 'de' ? 'Jetzt drucken' : language === 'en' ? 'Print now' : 'Stampa ora';
  const toolbarHtml = includePrintToolbar
    ? `
      <div class="no-print" style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 14px;margin-bottom:14px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;">
        <span style="font-size:10pt;font-weight:700;color:#1e1b4b;">${title}</span>
        <button onclick="window.focus();window.print();" style="cursor:pointer;background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;font-size:10pt;">
          ${printBtnLabel}
        </button>
      </div>
      <script>
        window.addEventListener('load', function () {
          setTimeout(function () {
            try { window.focus(); window.print(); } catch (e) {}
          }, 180);
        });
      </script>
    `
    : '';

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #ffffff;
      color: #0f172a;
      margin: 0;
      padding: 15px;
      font-size: 11pt;
      line-height: 1.4;
    }
    .header-banner {
      border-bottom: 2px solid #4f46e5;
      padding-bottom: 12px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .brand {
      font-size: 20pt;
      font-weight: 800;
      color: #1e1b4b;
      letter-spacing: -0.5px;
    }
    .brand span {
      color: #4f46e5;
      font-size: 11pt;
      background: #e0e7ff;
      padding: 2px 6px;
      border-radius: 4px;
      margin-left: 6px;
      font-weight: 700;
    }
    .subtitle {
      font-size: 11pt;
      color: #475569;
      margin-top: 3px;
    }
    .meta-info {
      text-align: right;
      font-size: 9pt;
      color: #64748b;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 22px;
    }
    .summary-card {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 8px;
      padding: 10px 14px;
    }
    .summary-title {
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748b;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .summary-value {
      font-size: 14pt;
      font-weight: 800;
      color: #0f172a;
    }
    .text-emerald { color: #059669 !important; }
    .text-rose { color: #dc2626 !important; }
    .text-indigo { color: #4f46e5 !important; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 9.5pt;
    }
    th {
      background-color: #f1f5f9;
      color: #334155;
      text-align: left;
      padding: 8px 10px;
      font-weight: 700;
      border-bottom: 2px solid #cbd5e1;
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
    }
    tr:nth-child(even) td {
      background-color: #f8fafc;
    }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-bold { font-weight: 700; }
    .badge {
      display: inline-block;
      font-size: 7.5pt;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #475569;
    }
    h2 {
      font-size: 11.5pt;
      font-weight: 800;
      color: #1e1b4b;
      margin: 0 0 5px 0;
    }
    p {
      margin: 0 0 6px 0;
      color: #1e293b;
      font-size: 9.8pt;
    }
    p:last-child {
      margin-bottom: 0;
    }
    ul {
      margin: 4px 0 6px 0;
      padding-left: 18px;
      color: #1e293b;
      font-size: 9.5pt;
    }
    li {
      margin-bottom: 3px;
    }
    .policy-meta {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 12px;
      font-size: 9.5pt;
      color: #334155;
    }
    .policy-section {
      border: 1px solid #e2e8f0;
      background: #ffffff;
      border-radius: 8px;
      padding: 9px 12px;
      margin-bottom: 9px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 8pt;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      html, body {
        height: auto !important;
        overflow: visible !important;
        padding: 0;
      }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  ${toolbarHtml}
  ${bodyFragmentHtml}
</body>
</html>`;
}

export function exportPrintableHtmlFallback(fullHtml: string): void {
  const filename = `myfinance_report_${getTodayIsoDate()}.html`;
  exportFileToDevice(fullHtml, filename, 'text/html;charset=utf-8', { folder: 'reports' });
}

export function printBodyFragmentDirectly(bodyFragmentHtml: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof window.print !== 'function') {
    return false;
  }

  cleanupPrintSheet();

  let printTriggered = false;
  const onBeforePrint = () => {
    printTriggered = true;
  };
  const onAfterPrint = () => {
    window.removeEventListener('beforeprint', onBeforePrint);
    cleanupPrintSheet();
  };

  try {
    const styleEl = document.createElement('style');
    styleEl.id = PRINT_STYLE_ID;
    styleEl.textContent = buildScopedSheetCss();
    document.head.appendChild(styleEl);

    const sheetEl = document.createElement('div');
    sheetEl.id = PRINT_SHEET_ID;
    sheetEl.innerHTML = bodyFragmentHtml;
    document.body.appendChild(sheetEl);

    document.documentElement.classList.add(PRINTING_DOC_CLASS);

    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    window.addEventListener('afterprint', onAfterPrint, { once: true });

    window.print();
    window.removeEventListener('beforeprint', onBeforePrint);

    const isEmbedded = window.self !== window.top;
    if (!printTriggered && isEmbedded) {
      window.removeEventListener('afterprint', onAfterPrint);
      cleanupPrintSheet();
      return false;
    }

    cleanupTimer = setTimeout(() => {
      window.removeEventListener('afterprint', onAfterPrint);
      cleanupPrintSheet();
    }, 120000);
    return true;
  } catch (err) {
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', onAfterPrint);
    cleanupPrintSheet();
    console.warn('Direct window.print() failed:', err);
    return false;
  }
}

export function tryOpenPrintableWindow(
  title: string,
  bodyFragmentHtml: string,
  language: 'it' | 'de' | 'en'
): boolean {
  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    return false;
  }
  const htmlWithToolbar = buildStandaloneFullHtml(title, bodyFragmentHtml, language, true);

  // 1. Try blank window + document.write first (works in Chrome popups & avoids blob origin restrictions)
  try {
    const popup = window.open('', '_blank');
    if (popup && popup.document) {
      popup.document.open();
      popup.document.write(htmlWithToolbar);
      popup.document.close();
      popup.focus();
      return true;
    }
  } catch (err) {
    console.warn('Blank window print fallback blocked:', err);
  }

  // 2. Fallback to Blob URL tab
  try {
    const blob = new Blob([htmlWithToolbar], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const popup = window.open(blobUrl, '_blank');
    if (popup) {
      setTimeout(() => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }, 60000);
      return true;
    }
    URL.revokeObjectURL(blobUrl);
    return false;
  } catch (err) {
    console.warn('Blob printable tab fallback blocked:', err);
    return false;
  }
}

function openInAppPrintPreview(detail: PrintPreviewEventDetail): boolean {
  if (typeof window === 'undefined') return false;
  window.dispatchEvent(new CustomEvent<PrintPreviewEventDetail>(PRINT_EVENT_NAME, { detail }));
  return true;
}

/**
 * Avvia la stampa diretta di un documento HTML formattato A4.
 */
export function printHtmlDocument({
  title,
  subtitle,
  contentHtml,
  language = 'it',
  onFallback,
}: PrintDocumentOptions): Promise<{ success: boolean; method: string }> {
  const isDe = language === 'de';
  const isEn = language === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';
  const dateLabel = isDe ? 'Datum' : isEn ? 'Date' : 'Data';
  const timeLabel = isDe ? 'Uhrzeit' : isEn ? 'Time' : 'Ora';
  const statusLabel = isDe
    ? 'Status: Lokal konsolidiert'
    : isEn
    ? 'Status: Locally consolidated'
    : 'Stato: Consolidato locale';
  const complianceLabel = isDe
    ? 'Dokument zur persönlichen Verwendung'
    : isEn
    ? 'Document for personal use'
    : 'Documento ad uso personale conforme';

  const bodyFragmentHtml = `
    <div class="header-banner">
      <div>
        <div class="brand">MyFinance <span>PRO</span></div>
        <div class="subtitle">${subtitle || title}</div>
      </div>
      <div class="meta-info">
        <div>${dateLabel}: <strong>${new Date().toLocaleDateString(locale)}</strong></div>
        <div>${timeLabel}: ${new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</div>
        <div>${statusLabel}</div>
      </div>
    </div>

    ${contentHtml}

    <div class="footer">
      <span>© 2026 Federico Pontedoro. All rights reserved. • My Finance Pro · Android Mobile Edition.</span>
      <span>${complianceLabel}</span>
    </div>
  `;

  const fullHtml = buildStandaloneFullHtml(title, bodyFragmentHtml, language, false);

  return new Promise((resolve) => {
    // 1. Capacitor AndroidPrint Plugin (async with confirmation from PrintManager)
    const capPrintPlugin = getCapacitorAndroidPrintPlugin();
    if (isCapacitorNative() && capPrintPlugin?.printHtml) {
      capPrintPlugin
        .printHtml({ html: fullHtml, jobName: title || 'MyFinance Pro' })
        .then(() => resolve({ success: true, method: 'capacitor_print_plugin' }))
        .catch(() => {
          const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;
          if (androidPrint?.printHtml) {
            try {
              androidPrint.printHtml(fullHtml, title || 'MyFinance Pro');
              resolve({ success: true, method: 'android_print_manager' });
              return;
            } catch {
              // Fall through to in-app preview
            }
          }
          openInAppPrintPreview({
            title,
            fullHtml,
            bodyFragmentHtml,
            language,
            onDownloadPdf: onFallback,
          });
          resolve({ success: false, method: 'preview' });
        });
      return;
    }

    // 2. Native Android PrintManager bridge (JavascriptInterface)
    const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;
    if (androidPrint?.printHtml) {
      try {
        androidPrint.printHtml(fullHtml, title || 'MyFinance Pro');
        resolve({ success: true, method: 'android_print_manager' });
        return;
      } catch (nativePrintErr) {
        console.warn('Android PrintManager error:', nativePrintErr);
      }
    }

    if (isCapacitorNative()) {
      openInAppPrintPreview({
        title,
        fullHtml,
        bodyFragmentHtml,
        language,
        onDownloadPdf: onFallback,
      });
      resolve({ success: false, method: 'preview' });
      return;
    }

    // 3. Browser / PWA / standalone HTML / Android WebView APK
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.print === 'function') {
      cleanupPrintSheet();

      let activityDetected = false;
      const markDetected = () => {
        activityDetected = true;
      };
      const onAfterPrint = () => {
        activityDetected = true;
        cleanupPrintSheet();
      };

      try {
        const styleEl = document.createElement('style');
        styleEl.id = PRINT_STYLE_ID;
        styleEl.textContent = buildScopedSheetCss();
        document.head.appendChild(styleEl);

        const sheetEl = document.createElement('div');
        sheetEl.id = PRINT_SHEET_ID;
        sheetEl.innerHTML = bodyFragmentHtml;
        document.body.appendChild(sheetEl);

        document.documentElement.classList.add(PRINTING_DOC_CLASS);

        window.addEventListener('beforeprint', markDetected, { once: true });
        window.addEventListener('blur', markDetected, { once: true });
        document.addEventListener('visibilitychange', markDetected, { once: true });
        window.addEventListener('afterprint', onAfterPrint, { once: true });

        window.print();

        const isEmbedded = window.self !== window.top;
        const isWebView = isAndroidWebViewEnvironment();

        if (isEmbedded && !activityDetected) {
          // Embedded preview iframe blocked window.print()
          window.removeEventListener('beforeprint', markDetected);
          window.removeEventListener('blur', markDetected);
          document.removeEventListener('visibilitychange', markDetected);
          window.removeEventListener('afterprint', onAfterPrint);
          cleanupPrintSheet();
        } else if (isWebView && !activityDetected) {
          // In an Android WebView APK (myfinance_app.html), wait briefly to check whether native PrintManager opened
          setTimeout(() => {
            window.removeEventListener('beforeprint', markDetected);
            window.removeEventListener('blur', markDetected);
            document.removeEventListener('visibilitychange', markDetected);
            if (activityDetected) {
              cleanupTimer = setTimeout(() => {
                window.removeEventListener('afterprint', onAfterPrint);
                cleanupPrintSheet();
              }, 120000);
              resolve({ success: true, method: 'window_print' });
            } else {
              // Standard Android WebView ignored window.print() silently -> show In-App Print Preview instead of silent no-op
              window.removeEventListener('afterprint', onAfterPrint);
              cleanupPrintSheet();
              openInAppPrintPreview({
                title,
                fullHtml,
                bodyFragmentHtml,
                language,
                onDownloadPdf: onFallback,
              });
              resolve({ success: false, method: 'preview' });
            }
          }, 480);
          return;
        } else {
          window.removeEventListener('beforeprint', markDetected);
          window.removeEventListener('blur', markDetected);
          document.removeEventListener('visibilitychange', markDetected);
          cleanupTimer = setTimeout(() => {
            window.removeEventListener('afterprint', onAfterPrint);
            cleanupPrintSheet();
          }, 120000);
          resolve({ success: true, method: 'window_print' });
          return;
        }
      } catch (err) {
        window.removeEventListener('beforeprint', markDetected);
        window.removeEventListener('blur', markDetected);
        document.removeEventListener('visibilitychange', markDetected);
        window.removeEventListener('afterprint', onAfterPrint);
        cleanupPrintSheet();
        console.warn('Synchronous window.print() blocked:', err);
      }
    }

    // 4. Printable browser tab fallback (for embedded iframe previews that allow popups)
    if (tryOpenPrintableWindow(title, bodyFragmentHtml, language)) {
      resolve({ success: true, method: 'popup_window' });
      return;
    }

    // 5. In-App Print Preview fallback (user sees the A4 report immediately instead of unrequested download)
    openInAppPrintPreview({
      title,
      fullHtml,
      bodyFragmentHtml,
      language,
      onDownloadPdf: onFallback,
    });
    resolve({ success: false, method: 'preview' });
  });
}

/**
 * Avvia la stampa diretta della schermata corrente (Tab "Schermata").
 */
export function triggerDirectWindowPrint(): boolean {
  cleanupPrintSheet();

  const capPrintPlugin = getCapacitorAndroidPrintPlugin();
  if (isCapacitorNative() && capPrintPlugin?.printCurrentPage) {
    void capPrintPlugin.printCurrentPage({ jobName: 'MyFinance Pro' }).catch(() => {});
    return true;
  }

  const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;
  if (androidPrint?.printCurrentPage) {
    try {
      androidPrint.printCurrentPage('MyFinance Pro');
      return true;
    } catch (err) {
      console.warn('Android PrintManager current page failed:', err);
    }
  }

  if (isCapacitorNative()) {
    return false;
  }
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    return false;
  }

  let printStarted = false;
  const handleBeforePrint = () => {
    printStarted = true;
  };

  try {
    window.addEventListener('beforeprint', handleBeforePrint, { once: true });
    window.print();
  } catch (err) {
    window.removeEventListener('beforeprint', handleBeforePrint);
    console.warn('Direct window.print() failed or blocked by iframe sandbox:', err);
    return false;
  }

  window.removeEventListener('beforeprint', handleBeforePrint);

  const isEmbedded = window.self !== window.top;
  if (!printStarted && isEmbedded) {
    return false;
  }

  return true;
}
