/**
 * Utility per la stampa sicura e compatibile con iFrame, WebView APK, mobile e browser desktop.
 * Usa PrintManager nativo su Capacitor Android, foglio A4 isolato (#myfinance-print-mount)
 * o iframe nascosto su browser, senza mai aprire inaspettatamente la condivisione file.
 */

import { isCapacitorNative } from './deviceStorage';

interface AndroidPrintBridge {
  printHtml?: (html: string, jobName: string) => void;
  printCurrentPage?: (jobName: string) => void;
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

export interface PrintDocumentResult {
  success: boolean;
  method: string;
  previewHtml?: string;
}

const PRINT_MOUNT_ID = 'myfinance-print-mount';
const PRINT_BODY_CLASS = 'myfinance-printing-sheet';

function getReportStyles(): string {
  return `
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body, .mf-print-sheet {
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
      gap: 12px;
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
      gap: 10px;
    }
    @media print {
      html, body {
        height: auto !important;
        overflow: visible !important;
        padding: 0;
      }
      .no-print { display: none !important; }
    }
  `;
}

function getScopedSheetStyles(): string {
  return `
    #myfinance-print-mount .mf-print-sheet {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #ffffff !important;
      color: #0f172a !important;
      margin: 0;
      padding: 8px;
      font-size: 10.5pt;
      line-height: 1.4;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    #myfinance-print-mount .mf-print-sheet * {
      box-sizing: border-box;
    }
    #myfinance-print-mount .header-banner {
      border-bottom: 2px solid #4f46e5;
      padding-bottom: 12px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    #myfinance-print-mount .brand {
      font-size: 19pt;
      font-weight: 800;
      color: #1e1b4b !important;
    }
    #myfinance-print-mount .brand span {
      color: #4f46e5 !important;
      font-size: 10.5pt;
      background: #e0e7ff !important;
      padding: 2px 6px;
      border-radius: 4px;
      margin-left: 6px;
      font-weight: 700;
    }
    #myfinance-print-mount .subtitle {
      font-size: 10.5pt;
      color: #475569 !important;
      margin-top: 3px;
    }
    #myfinance-print-mount .meta-info {
      text-align: right;
      font-size: 8.5pt;
      color: #64748b !important;
    }
    #myfinance-print-mount .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    #myfinance-print-mount .summary-card {
      border: 1px solid #e2e8f0 !important;
      background: #f8fafc !important;
      border-radius: 8px;
      padding: 10px 12px;
    }
    #myfinance-print-mount .summary-title {
      font-size: 8pt;
      text-transform: uppercase;
      color: #64748b !important;
      font-weight: 700;
      margin-bottom: 4px;
    }
    #myfinance-print-mount .summary-value {
      font-size: 13pt;
      font-weight: 800;
      color: #0f172a !important;
    }
    #myfinance-print-mount .text-emerald { color: #059669 !important; }
    #myfinance-print-mount .text-rose { color: #dc2626 !important; }
    #myfinance-print-mount .text-indigo { color: #4f46e5 !important; }
    #myfinance-print-mount table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 9pt;
    }
    #myfinance-print-mount th {
      background-color: #f1f5f9 !important;
      color: #334155 !important;
      text-align: left;
      padding: 7px 9px;
      font-weight: 700;
      border-bottom: 2px solid #cbd5e1 !important;
      font-size: 8pt;
      text-transform: uppercase;
    }
    #myfinance-print-mount td {
      padding: 6px 9px;
      border-bottom: 1px solid #e2e8f0 !important;
      color: #1e293b !important;
    }
    #myfinance-print-mount tr:nth-child(even) td {
      background-color: #f8fafc !important;
    }
    #myfinance-print-mount .text-right { text-align: right; }
    #myfinance-print-mount .text-center { text-align: center; }
    #myfinance-print-mount .font-bold { font-weight: 700; }
    #myfinance-print-mount .badge {
      display: inline-block;
      font-size: 7.5pt;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: #f1f5f9 !important;
      color: #475569 !important;
    }
    #myfinance-print-mount .footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0 !important;
      font-size: 8pt;
      color: #64748b !important;
      display: flex;
      justify-content: space-between;
    }
  `;
}

function cleanupPrintMount(): void {
  if (typeof document === 'undefined') return;
  document.body?.classList.remove(PRINT_BODY_CLASS);
  const existing = document.getElementById(PRINT_MOUNT_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function mountPrintSheet(bodyInnerHtml: string): void {
  if (typeof document === 'undefined' || !document.body) return;
  cleanupPrintMount();

  const mount = document.createElement('div');
  mount.id = PRINT_MOUNT_ID;
  mount.innerHTML = `<style>${getScopedSheetStyles()}</style><div class="mf-print-sheet">${bodyInnerHtml}</div>`;
  document.body.appendChild(mount);
  document.body.classList.add(PRINT_BODY_CLASS);

  const onAfterPrint = () => {
    window.removeEventListener('afterprint', onAfterPrint);
    cleanupPrintMount();
  };
  window.addEventListener('afterprint', onAfterPrint);
  setTimeout(cleanupPrintMount, 45000);
}

function isAndroidWebViewEnv(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isWv = /; wv\)/i.test(ua);
  const isFileAndroid = window.location?.protocol === 'file:' && /Android/i.test(ua);
  return isCapacitorNative() || isWv || isFileAndroid;
}

/**
 * Avvia la stampa di un documento HTML formattato in modo sicuro.
 * 1. Usa MyFinanceAndroidPrint nativo su Capacitor Android
 * 2. Usa iframe nascosto / foglio A4 isolato (#myfinance-print-mount) su browser
 * 3. In WebView APK prive di PrintManager apre l'anteprima A4 in-app invece di forzare la condivisione file
 */
export function printHtmlDocument({
  title,
  subtitle,
  contentHtml,
  language = 'it',
  onFallback,
}: PrintDocumentOptions): Promise<PrintDocumentResult> {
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

  const bodyInnerHtml = `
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

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="${language}">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${title}</title>
      <style>${getReportStyles()}</style>
    </head>
    <body>
      ${bodyInnerHtml}
    </body>
    </html>
  `;

  return new Promise((resolve) => {
    const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;

    // 0. Native Android Capacitor PrintManager direct dialog (if bridge is available)
    if (androidPrint?.printHtml) {
      try {
        androidPrint.printHtml(fullHtml, title || 'MyFinance Pro');
        resolve({ success: true, method: 'android_print_manager' });
        return;
      } catch (nativePrintErr) {
        console.warn('Android PrintManager error:', nativePrintErr);
      }
    }

    // 1. In Capacitor without bridge or stock Android WebView (e.g. HTML-to-APK wrapper)
    // Mount the isolated A4 print sheet (so if the wrapper hooks window.print() it prints A4 white,
    // never dark UI!) AND return previewHtml if WebView ignores window.print().
    if (isAndroidWebViewEnv()) {
      mountPrintSheet(bodyInnerHtml);
      let afterPrintFired = false;
      const markPrinted = () => {
        afterPrintFired = true;
      };
      window.addEventListener('afterprint', markPrinted, { once: true });

      if (!isCapacitorNative() && typeof window.print === 'function') {
        try {
          window.focus();
          window.print();
        } catch (err) {
          console.warn('WebView window.print failed:', err);
        }
      }

      setTimeout(() => {
        window.removeEventListener('afterprint', markPrinted);
        if (afterPrintFired) {
          resolve({ success: true, method: 'webview_window_print' });
        } else {
          onFallback?.('webview_preview');
          resolve({ success: false, method: 'webview_preview', previewHtml: fullHtml });
        }
      }, 350);
      return;
    }

    // 2. Browser desktop/mobile: monta sempre il foglio A4 isolato e prova prima iframe
    mountPrintSheet(bodyInnerHtml);

    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('title', 'Stampa Documento');
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentWindow?.document;
      if (frameDoc && iframe.contentWindow) {
        frameDoc.open();
        frameDoc.write(fullHtml);
        frameDoc.close();

        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            resolve({ success: true, method: 'iframe' });
          } catch (printErr) {
            console.warn('Iframe print failed, trying window.print with isolated sheet:', printErr);
            if (tryTopWindowPrint()) {
              resolve({ success: true, method: 'window_print_sheet' });
            } else {
              onFallback?.('preview_only');
              resolve({ success: false, method: 'preview_only', previewHtml: fullHtml });
            }
          } finally {
            setTimeout(() => {
              if (document.body.contains(iframe)) {
                document.body.removeChild(iframe);
              }
            }, 3000);
          }
        }, 250);
        return;
      }
    } catch (err) {
      console.warn('Iframe creation error:', err);
    }

    if (tryTopWindowPrint()) {
      resolve({ success: true, method: 'window_print_sheet' });
      return;
    }

    onFallback?.('preview_only');
    resolve({ success: false, method: 'preview_only', previewHtml: fullHtml });
  });
}

function tryTopWindowPrint(): boolean {
  try {
    window.focus();
    window.print();
    return true;
  } catch (err) {
    console.warn('Top window.print() failed:', err);
    return false;
  }
}

/**
 * Ristampa un documento HTML completo già generato per l'anteprima A4,
 * montando nuovamente il foglio isolato (#myfinance-print-mount) prima di window.print().
 */
export function printRawHtmlPreview(fullHtml: string, title = 'MyFinance Pro'): boolean {
  const androidPrint = typeof window !== 'undefined' ? window.MyFinanceAndroidPrint : undefined;
  if (androidPrint?.printHtml) {
    try {
      androidPrint.printHtml(fullHtml, title);
      return true;
    } catch (err) {
      console.warn('Android PrintManager preview print failed:', err);
    }
  }

  const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyInner = bodyMatch ? bodyMatch[1] : fullHtml;
  mountPrintSheet(bodyInner);
  return tryTopWindowPrint();
}

/**
 * Tentativo sicuro di triggerare la stampa diretta della finestra corrente.
 */
export function triggerDirectWindowPrint(): boolean {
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
  return tryTopWindowPrint();
}

