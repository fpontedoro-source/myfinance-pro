import React, { useEffect, useRef, useState } from 'react';
import { X, Printer, FileDown, ExternalLink, Info } from 'lucide-react';
import { Language } from '../utils/translations';
import {
  PRINT_EVENT_NAME,
  PrintPreviewEventDetail,
  exportPrintableHtmlFallback,
  printBodyFragmentDirectly,
  tryNativeAndroidPrintHtml,
  tryOpenPrintableWindow,
} from '../utils/printHelper';

interface PrintPreviewModalProps {
  language: Language;
  onShowToast?: (message: string) => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  language,
  onShowToast,
}) => {
  const [payload, setPayload] = useState<PrintPreviewEventDetail | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<PrintPreviewEventDetail>;
      if (customEvent.detail?.fullHtml) {
        setPayload(customEvent.detail);
      }
    };
    window.addEventListener(PRINT_EVENT_NAME, handler);
    return () => window.removeEventListener(PRINT_EVENT_NAME, handler);
  }, []);

  useEffect(() => {
    const onTopBack = (event: Event) => {
      if (payload) {
        event.preventDefault();
        setPayload(null);
      }
    };
    window.addEventListener('myfinance-top-back', onTopBack);
    return () => window.removeEventListener('myfinance-top-back', onTopBack);
  }, [payload]);

  if (!payload) return null;

  const activeLang = payload.language || language;
  const isDe = activeLang === 'de';
  const isEn = activeLang === 'en';

  const handleRetryDirectPrint = async () => {
    const nativeStarted = await tryNativeAndroidPrintHtml(payload.fullHtml, payload.title);
    if (nativeStarted) {
      onShowToast?.(
        isDe
          ? 'Druckdialog geöffnet.'
          : isEn
            ? 'Print dialog opened.'
            : 'Finestra di stampa inviata al dispositivo.'
      );
      return;
    }

    // Invoke main-window #myfinance-print-sheet synchronously (single print invocation)
    const started = printBodyFragmentDirectly(payload.bodyFragmentHtml);
    if (started) {
      onShowToast?.(
        isDe
          ? 'Druckdialog geöffnet.'
          : isEn
            ? 'Print dialog opened.'
            : 'Finestra di stampa inviata al dispositivo.'
      );
      return;
    }

    const tabOpened = tryOpenPrintableWindow(
      payload.title,
      payload.bodyFragmentHtml,
      activeLang
    );
    if (!tabOpened) {
      onShowToast?.(
        isDe
          ? 'Direktdruck blockiert: Nutzen Sie „PDF (A4) laden“.'
          : isEn
            ? 'Direct printing blocked: Use "Download PDF (A4)".'
            : 'Stampa diretta bloccata qui: usa "Scarica PDF (A4)".'
      );
    }
  };

  const handleOpenInTab = () => {
    const opened = tryOpenPrintableWindow(
      payload.title,
      payload.bodyFragmentHtml,
      activeLang
    );
    if (!opened) {
      onShowToast?.(
        isDe
          ? 'Neuer Tab wird von dieser WebView blockiert: Nutzen Sie „PDF (A4) herunterladen“.'
          : isEn
            ? 'Popup tab blocked in this WebView: use "Download PDF (A4)".'
            : 'Nuova scheda bloccata in questa WebView: usa "Scarica PDF (A4)".'
      );
    }
  };

  const handleDownloadPdf = () => {
    if (payload.onDownloadPdf) {
      payload.onDownloadPdf('preview_download');
    } else {
      exportPrintableHtmlFallback(payload.fullHtml);
      onShowToast?.(
        isDe
          ? 'Druckdokument gespeichert.'
          : isEn
            ? 'Printable document saved.'
            : 'Documento stampabile salvato nella cartella Report.'
      );
    }
    setPayload(null);
  };

  return (
    <div
      id="myfinance-print-preview-modal"
      className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-[10060] flex items-center justify-center p-2 sm:p-4 no-print animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) setPayload(null);
      }}
    >
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-3xl h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 flex items-center justify-center flex-shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                {isDe
                  ? 'Druckvorschau (A4)'
                  : isEn
                    ? 'Print Preview (A4)'
                    : 'Anteprima di Stampa (A4)'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">{payload.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPayload(null)}
            aria-label={isDe ? 'Schließen' : isEn ? 'Close' : 'Chiudi'}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-start gap-2 text-[11px] text-amber-200 flex-shrink-0">
          <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            {isDe
              ? 'Diese App-Umgebung/WebView öffnet das System-Druckfenster nicht automatisch. Wählen Sie unten Drucken, Browser-Tab oder PDF (A4).'
              : isEn
                ? 'This preview/WebView blocked automatic system printing. Use Print, Open in Browser, or Download PDF (A4) below.'
                : 'Questa anteprima o WebView non ha aperto automaticamente il dialogo di stampa di sistema. Usa i pulsanti qui sotto per stampare o salvare il PDF A4.'}
          </span>
        </div>

        {/* White A4 Preview */}
        <div className="flex-1 bg-slate-800/80 p-2 sm:p-4 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={payload.title}
            srcDoc={payload.fullHtml}
            className="w-full h-full bg-white rounded-2xl shadow-xl border border-slate-700"
          />
        </div>

        {/* Action Buttons */}
        <div className="p-3.5 sm:p-4 border-t border-slate-800 bg-slate-900 grid grid-cols-1 sm:grid-cols-3 gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={handleRetryDirectPrint}
            className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition active:scale-95"
          >
            <Printer className="w-4 h-4" />
            <span>
              {isDe ? 'Drucken' : isEn ? 'Print' : 'Avvia Stampa'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenInTab}
            className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            <ExternalLink className="w-4 h-4 text-cyan-400" />
            <span>
              {isDe ? 'Im Browser öffnen' : isEn ? 'Open in Browser' : 'Apri in Scheda'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            <FileDown className="w-4 h-4" />
            <span>
              {isDe ? 'PDF (A4) laden' : isEn ? 'Download PDF (A4)' : 'Scarica PDF (A4)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
