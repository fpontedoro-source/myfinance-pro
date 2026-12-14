import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  Globe,
  Smartphone,
  Database,
  Mail,
  Copy,
  Check,
  ExternalLink,
  Printer,
  Trash2,
  Ban,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Language } from '../utils/translations';
import { printHtmlDocument } from '../utils/printHelper';
import { isCapacitorNative, savePdfDocument } from '../utils/deviceStorage';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onShowToast?: (msg: string) => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  language,
  onShowToast,
}) => {
  const [viewLang, setViewLang] = useState<Language>(language);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setViewLang(language);
  }, [language, isOpen]);

  if (!isOpen) return null;

  const isDe = viewLang === 'de';
  const isEn = viewLang === 'en';

  const isPublicHttpOrigin =
    typeof window !== 'undefined' &&
    !isCapacitorNative() &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    !['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);

  const publicPolicyUrl = isPublicHttpOrigin
    ? `${window.location.origin}/privacy-policy.html`
    : 'https://<il-tuo-dominio-web>/privacy-policy.html';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicPolicyUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
      if (onShowToast) {
        onShowToast(
          isDe
            ? 'Privacy-Policy-URL kopiert!'
            : isEn
              ? 'Privacy Policy URL copied!'
              : 'URL Privacy Policy copiato negli appunti!'
        );
      }
    } catch {
      if (onShowToast) {
        onShowToast(
          isDe
            ? 'Kopieren nicht möglich. URL manuell markieren.'
            : isEn
              ? 'Could not copy automatically. Select URL manually.'
              : 'Copia automatica non riuscita. Copia il link manualmente.'
        );
      }
    }
  };

  const savePrivacyPolicyPdfFallback = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = 210;
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'FD');
      doc.setFillColor(79, 70, 229);
      doc.rect(margin, y, 3, 24, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(
        isDe
          ? 'Datenschutzerklaerung - MyFinance Pro'
          : isEn
            ? 'Privacy Policy - MyFinance Pro'
            : 'Privacy Policy - MyFinance Pro',
        margin + 7,
        y + 10
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        isDe
          ? 'Entwickler: Federico Pontedoro (fpontedoro@gmail.com) | Stand: 11.12.2026'
          : isEn
            ? 'Developer: Federico Pontedoro (fpontedoro@gmail.com) | Updated: Dec 11, 2026'
            : 'Titolare: Federico Pontedoro (fpontedoro@gmail.com) | Aggiornato: 11/12/2026',
        margin + 7,
        y + 18
      );
      y += 30;

      const pdfBlocks = isDe
        ? [
            ['1. Verantwortlicher & Kontakt', 'MyFinance Pro (Smartphone, Tablet & Web) wird von Federico Pontedoro entwickelt. Kontakt: fpontedoro@gmail.com.'],
            ['2. 100% Lokale Speicherung & Eigene App-Ordner', 'Alle Konten, Buchungen, Budgets, Ziele, Dauerbuchungen, Schulden/Forderungen, CSV/Excel-Importe (100% lokal verarbeitet), Anzeige-Einstellungen (Sprache, Zoom 70-150%) und Profil bleiben lokal (LocalStorage, IndexedDB, Android Directory.Data) - getrennt von Chrome. Backups, Auszuege und PDFs werden auf Android direkt in eigene Unterordner unter Documents/MyFinance_Pro/ (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti) gespeichert. Passwort-Hash (SHA-256 mit Salt) & lokaler OTP-Reset; keine Biometrie.'],
            ['3. Optionale Online-Funktionen & Nativer Druck', 'Wechselkurse: anonymer Leseabruf oeffentlicher Kurse (EZB / Frankfurter & ExchangeRate-API) ohne personenbezogene Daten. E-Mail/Reset nutzt Ihre lokale E-Mail-App (mailto:) oder einen selbst konfigurierten Webhook. Der A4-Druck erfolgt lokal ueber Android PrintManager bzw. die In-App-Druckvorschau ohne Server-Upload.'],
            ['4. Geraeteberechtigungen (Play Store Konform)', 'Dateizugriff nur beim Import/Export (.JSON, .CSV, .XLSX, .PDF) in den eigenen App-Ordnern sowie optionale lokale Benachrichtigungen. Keine Kamera-, Standort-/GPS-, Kontakt-, Anruflisten-, SMS- oder Biometrie-Zugriffe.'],
            ['5. Keine Werbung, kein Tracking, keine KI & Finanzhinweis', 'Keine Werbung, keine Tracker, keine KI-Profilbildung, kein Datenverkauf. Reines persoenliches Budget-Werkzeug ohne Kreditvergabe oder Anlageberatung.'],
            ['6. Ihre 6 DSGVO-Rechte (Art. 15-21)', 'Auskunft, Berichtigung, Loeschung, Einschraenkung, Datenuebertragbarkeit (.JSON/.CSV/.PDF) und Widerspruch (fpontedoro@gmail.com).'],
          ]
        : isEn
          ? [
              ['1. Developer & Contact', 'MyFinance Pro (Smartphone, Tablet & Web) is developed by Federico Pontedoro. Contact: fpontedoro@gmail.com.'],
              ['2. 100% Local Storage & Dedicated Phone Folders', 'All accounts, transactions, budgets, goals, schedules, debts/credits, CSV/Excel imports (parsed 100% locally in-memory), UI preferences (language, zoom 70-150%), and optional profile stay on your device (LocalStorage, IndexedDB, Android sandbox Directory.Data), isolated from Chrome. Backups, statements, and PDFs save into organized Documents/MyFinance_Pro/ subfolders (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). Unlock password uses salted SHA-256 + local OTP reset; zero biometrics.'],
              ['3. Optional Online Features & Local Printing', 'FX Rates: anonymous read-only lookup of public rates (ECB / Frankfurter & ExchangeRate-API) with zero personal data. Email/Recovery uses your local email client (mailto:) or user-configured webhook. A4 printing runs locally via Android PrintManager or in-app Print Preview with zero server upload.'],
              ['4. Device Permissions (Play Store Compliant)', 'Storage access is used only for your explicit imports/exports (.JSON, .CSV, .XLSX, .PDF) inside dedicated app folders alongside optional local notifications. Zero camera, GPS/location, contacts, call log, SMS, or biometric permissions.'],
              ['5. No Ads, No Tracking, No AI & Finance Disclosure', 'Zero ads, zero tracking SDKs, zero AI profiling, zero data selling. Purely a personal budgeting utility with no loans or regulated financial advice.'],
              ['6. Your 6 GDPR Rights (Art. 15-21)', 'Right of access, rectification, erasure, restriction, portability (.JSON/.CSV/.PDF), and objection (fpontedoro@gmail.com).'],
            ]
          : [
              ['1. Titolare & Contatti', 'MyFinance Pro (Smartphone, Tablet e Web) e sviluppata da Federico Pontedoro. Contatto privacy: fpontedoro@gmail.com.'],
              ['2. Archiviazione 100% Locale & Cartelle Dedicate', 'Conti, movimenti, categorie, budget, obiettivi, scadenze, debiti/crediti, importazioni CSV/Excel (elaborate al 100% in locale), preferenze schermo (lingua, zoom 70-150%) e profilo restano sul dispositivo (LocalStorage, IndexedDB, sandbox Android Directory.Data), separati da Chrome. Backup, estratti conto e PDF vengono salvati su Android nelle cartelle dedicate Documents/MyFinance_Pro/ (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). Password salvata come hash SHA-256 con salt e recupero OTP locale (nessun dato biometrico).'],
              ['3. Servizi Online Facoltativi & Stampa Locale', 'Tassi di Cambio: richiesta anonima di sola lettura alle API pubbliche (BCE / Frankfurter e ExchangeRate-API) senza dati personali. Email/Estratto conto usa la tua app email (mailto:) o un webhook configurato dall\'utente. La stampa A4 avviene localmente tramite Android PrintManager o Anteprima in-app senza invio a server esterni.'],
              ['4. Permessi Dispositivo (Conformita Play Store)', 'Accesso ai file solo per import/export volontari (.JSON, .CSV, .XLSX, .PDF) nelle cartelle app e notifiche locali facoltative. Nessun accesso a fotocamera, posizione GPS, contatti, registro chiamate, SMS o impronta digitale.'],
              ['5. Zero Pubblicita, Tracker, AI e Nota Finanziaria', 'Nessun banner pubblicitario, nessun tracker, nessuna profilazione AI, nessuna vendita dati. Strumento personale di gestione budget: non eroga prestiti ne consulenza finanziaria.'],
              ['6. I 6 Diritti GDPR (Art. 15-21)', 'Accesso, rettifica, cancellazione/oblio, limitazione, portabilita (.JSON/.CSV/.PDF) e opposizione (fpontedoro@gmail.com).'],
            ];

      pdfBlocks.forEach(([heading, body]) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(79, 70, 229);
        doc.text(heading, margin, y);
        y += 4.8;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(51, 65, 85);
        const lines = doc.splitTextToSize(body, contentWidth);
        doc.text(lines, margin, y);
        y += lines.length * 4 + 4;
      });

      const pdfName = isDe
        ? 'MyFinance_Pro_Datenschutz.pdf'
        : isEn
          ? 'MyFinance_Pro_Privacy_Policy.pdf'
          : 'MyFinance_Pro_Privacy_Policy.pdf';
    savePdfDocument(doc, pdfName, { folder: 'documents' });
    onShowToast?.(
      isDe
        ? `Direktdruck nicht verfügbar – PDF gespeichert: ${pdfName}`
        : isEn
          ? `Direct print unavailable – Privacy PDF saved: ${pdfName}`
          : `Stampa diretta non disponibile: Privacy Policy PDF salvata (${pdfName})`
    );
  };

  const handlePrintPolicy = () => {

    const title = isDe
      ? 'Datenschutzerklärung — MyFinance Pro'
      : isEn
        ? 'Privacy Policy — MyFinance Pro'
        : 'Privacy Policy — MyFinance Pro';

    const sectionsHtml = isDe
      ? `
        <div class="policy-meta">
          <strong>Verantwortlicher / Entwickler:</strong> Federico Pontedoro (<a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>) · <strong>Stand:</strong> 11.12.2026
        </div>
        <div class="policy-section">
          <h2>1. Verantwortlicher &amp; Kontakt</h2>
          <p>MyFinance Pro (optimiert für Smartphone, Tablet &amp; Web) wird von Federico Pontedoro entwickelt. Für Datenschutzfragen wenden Sie sich jederzeit an <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</p>
        </div>
        <div class="policy-section">
          <h2>2. 100% Lokale Datenspeicherung &amp; Eigene App-Ordner</h2>
          <p>Alle Konten, Buchungen, Kategorien, Budgets, Sparziele, Dauerbuchungen, Schulden/Forderungen, Anzeige-Einstellungen (Sprache, Seiten-Zoom 70%–150%) sowie Ihr optionales lokales Profil werden ausschließlich lokal im Gerätespeicher (LocalStorage, IndexedDB und private Android-Sandbox Directory.Data) gespeichert — vollständig getrennt vom Chrome-Verlauf. Exporte, Backups und PDF-Dokumente werden auf Android automatisch in dedizierte Unterordner unter <strong>Documents/MyFinance_Pro/</strong> (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti) abgelegt. Bankauszüge (.CSV / .XLSX) werden zu 100% lokal verarbeitet, ohne Server-Upload. Ihr Passwort wird nur als gesalzener SHA-256-Hash abgelegt; der optionale OTP-Reset erfolgt rein lokal ohne biometrische/Fingerabdruck-Daten.</p>
        </div>
        <div class="policy-section">
          <h2>3. Optionale Online-Funktionen &amp; Lokaler A4-Druck</h2>
          <ul>
            <li><strong>Wechselkurse:</strong> Anonyme Leseabfrage öffentlicher Referenzkurse (EZB / Frankfurter &amp; ExchangeRate-API) ohne personenbezogene Daten.</li>
            <li><strong>E-Mail, Auto-Backup &amp; Nativer Druck:</strong> Nutzt Ihre lokale E-Mail-App (mailto:), einen selbst hinterlegten Webhook oder den nativen Android-Druckdienst (PrintManager) bzw. die In-App-Druckvorschau ohne Server-Upload.</li>
          </ul>
        </div>
        <div class="policy-section">
          <h2>4. Geräteberechtigungen (Google Play Konformität)</h2>
          <p>Dateizugriff und lokale Benachrichtigungen werden ausschließlich genutzt, wenn Sie CSV/Excel/JSON/PDF importieren/exportieren (in die dedizierten App-Ordner) oder Zahlungserinnerungen aktivieren. Keine Kamera-, Standort-/GPS-, Kontakt-, Anruflisten-, SMS- oder Biometrie-Berechtigungen.</p>
        </div>
        <div class="policy-section">
          <h2>5. Keine Werbung, kein Tracking, keine KI &amp; Finanzhinweis</h2>
          <p>Keine Werbebanner, keine Drittanbieter-Tracker, keine KI-Profilbildung, kein Datenverkauf. MyFinance Pro ist ein reines persönliches Budget-Werkzeug und bietet keine Kredite oder regulierte Finanzberatung an.</p>
        </div>
        <div class="policy-section">
          <h2>6. Ihre 6 DSGVO-Rechte &amp; Datenlöschung</h2>
          <p>Gemäß DSGVO behalten Sie die volle Kontrolle über Ihre lokal gespeicherten Daten. Sie haben folgende 6 Rechte:</p>
          <ul>
            <li><strong>1. Auskunftsrecht (Art. 15):</strong> Alle gespeicherten Konten, Buchungen und Profildaten jederzeit direkt in der App einsehen.</li>
            <li><strong>2. Recht auf Berichtigung (Art. 16):</strong> Jede Buchung, Kategorie oder Profilangabe direkt bearbeiten (inkl. Saldenabgleich).</li>
            <li><strong>3. Recht auf Löschung (Art. 17):</strong> Einzelne Einträge oder sämtliche App-Daten unwiderruflich über die Geräteeinstellungen bzw. Deinstallation löschen.</li>
            <li><strong>4. Recht auf Einschränkung (Art. 18):</strong> Online-Abrufe (z. B. Wechselkurse) oder Erinnerungen jederzeit deaktiviert lassen; die App läuft 100% offline.</li>
            <li><strong>5. Recht auf Datenübertragbarkeit (Art. 20):</strong> Vollständigen Datenexport jederzeit als <strong>.JSON, .CSV oder .PDF</strong> durchführen.</li>
            <li><strong>6. Widerspruchsrecht (Art. 21):</strong> Keine Profilbildung, kein Tracking und keine Werbung; Beschwerden oder Anfragen an <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</li>
          </ul>
        </div>
      `
      : isEn
        ? `
        <div class="policy-meta">
          <strong>Developer / Data Controller:</strong> Federico Pontedoro (<a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>) · <strong>Updated:</strong> Dec 11, 2026
        </div>
        <div class="policy-section">
          <h2>1. Developer &amp; Contact</h2>
          <p>MyFinance Pro (adaptive for Smartphone, Tablet &amp; Web) is developed by Federico Pontedoro. For any privacy inquiry, contact <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</p>
        </div>
        <div class="policy-section">
          <h2>2. 100% Local Device Storage &amp; Dedicated App Folders</h2>
          <p>All accounts, transactions, categories, budgets, goals, recurring schedules, debts/credits, display preferences (language, page zoom 70%–150%), and your optional local profile stay exclusively inside your device storage (LocalStorage, IndexedDB, and the private Android app sandbox Directory.Data), completely isolated from Chrome browsing history. On Android, backups, statements, and PDFs save cleanly inside dedicated <strong>Documents/MyFinance_Pro/</strong> subfolders (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). CSV/Excel bank statement files are parsed 100% locally in-memory without any server upload. Your unlock password is stored solely as a salted SHA-256 hash with local OTP recovery (zero biometric or fingerprint data is collected).</p>
        </div>
        <div class="policy-section">
          <h2>3. Optional Online Features &amp; Local Printing</h2>
          <ul>
            <li><strong>FX Rates:</strong> Anonymous read-only lookup of public ECB / Frankfurter &amp; ExchangeRate-API exchange rates with zero personal data transmitted.</li>
            <li><strong>Email, Auto-Backup &amp; Native Print:</strong> Uses your local device email app (mailto:), a user-configured webhook, local storage into your dedicated app folders, or native Android PrintManager / in-app A4 Print Preview with zero server upload.</li>
          </ul>
        </div>
        <div class="policy-section">
          <h2>4. Device Permissions (Play Store Compliant)</h2>
          <p>File storage and local notifications are accessed only when you choose to import/export CSV, Excel, JSON, or PDF files (into dedicated app folders) or enable reminders. Zero camera, GPS location, contacts, call log, SMS, or biometric permissions are used.</p>
        </div>
        <div class="policy-section">
          <h2>5. No Ads, No Tracking, No AI &amp; Financial Disclaimer</h2>
          <p>No advertisements, no third-party tracking SDKs, no AI data collection, and no data selling. MyFinance Pro is purely a personal expense tracker and does not provide loans or regulated financial advice.</p>
        </div>
        <div class="policy-section">
          <h2>6. Your 6 GDPR Rights &amp; Data Deletion</h2>
          <p>Under the GDPR, you retain full ownership of your locally stored records. Your 6 rights include:</p>
          <ul>
            <li><strong>1. Right of Access (Art. 15):</strong> Inspect all stored accounts, transactions, and profile info directly inside the app anytime.</li>
            <li><strong>2. Right to Rectification (Art. 16):</strong> Edit or correct any transaction, account, category, or balance entry directly.</li>
            <li><strong>3. Right to Erasure (Art. 17):</strong> Delete individual entries or permanently wipe all data by clearing app storage or uninstalling.</li>
            <li><strong>4. Right to Restriction (Art. 18):</strong> Keep optional online FX lookups or notifications disabled; the app works 100% offline.</li>
            <li><strong>5. Right to Data Portability (Art. 20):</strong> Export all your data anytime in <strong>.JSON, .CSV, or .PDF</strong> format.</li>
            <li><strong>6. Right to Object (Art. 21):</strong> Zero profiling, tracking, or ads; direct any request or objection to <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</li>
          </ul>
        </div>
      `
        : `
        <div class="policy-meta">
          <strong>Titolare / Sviluppatore:</strong> Federico Pontedoro (<a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>) · <strong>Aggiornato:</strong> 11/12/2026
        </div>
        <div class="policy-section">
          <h2>1. Titolare &amp; Contatti</h2>
          <p>Sviluppatore e Titolare del trattamento: Federico Pontedoro (MyFinance Pro per Smartphone, Tablet e Web). Per qualsiasi richiesta sulla privacy scrivi a <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</p>
        </div>
        <div class="policy-section">
          <h2>2. Archiviazione 100% Locale &amp; Cartelle Dedicate sul Telefono</h2>
          <p>Tutti i conti, movimenti, categorie, budget, obiettivi, scadenze, debiti/crediti, preferenze visive (lingua, zoom 70%–150%) e il profilo locale (Nome, Cognome, Email) restano esclusivamente nella memoria privata del tuo dispositivo (LocalStorage, IndexedDB e sandbox interna nativa Android Directory.Data, separata da Google Chrome: cancellare la cronologia di Chrome non elimina i dati dell'app). Su Android backup, estratti conto, PDF ed export CSV vengono organizzati automaticamente nelle sottocartelle dedicate <strong>Documents/MyFinance_Pro/</strong> (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). I file bancari CSV/Excel vengono letti al 100% in locale senza invio a server esterni. La password è salvata solo come hash crittografico SHA-256 con salt casuale e recupero OTP locale; nessun dato biometrico o impronta digitale viene raccolto.</p>
        </div>
        <div class="policy-section">
          <h2>3. Servizi Online Facoltativi &amp; Stampa Locale</h2>
          <ul>
            <li><strong>Tassi di Cambio:</strong> Chiamata anonima di sola lettura alle API pubbliche BCE / Frankfurter ed ExchangeRate-API (nessun dato personale inviato).</li>
            <li><strong>Email, Auto-Backup &amp; Stampa Nativa:</strong> Utilizza l'app email del dispositivo (mailto:), eventuale webhook configurato dall'utente, le cartelle dedicate sul telefono oppure il servizio locale Android PrintManager e l'Anteprima A4 in-app senza alcun caricamento su server.</li>
          </ul>
        </div>
        <div class="policy-section">
          <h2>4. Permessi Dispositivo (Conformità Play Store)</h2>
          <p>Accesso ai file e notifiche locali sono richiesti solo quando scegli di importare/esportare CSV, Excel, JSON o PDF nelle cartelle app dedicate oppure attivare i promemoria. Nessun accesso a fotocamera, posizione GPS, contatti, registro chiamate, SMS o lettore impronte.</p>
        </div>
        <div class="policy-section">
          <h2>5. Zero Pubblicità, Tracker, AI e Nota Finanziaria</h2>
          <p>Nessun banner pubblicitario, nessun tracker di terze parti, nessuna analisi AI sui dati, nessuna vendita di informazioni. MyFinance Pro è uno strumento personale di gestione spese e budget: non eroga prestiti né consulenza finanziaria regolamentata.</p>
        </div>
        <div class="policy-section">
          <h2>6. I 6 Diritti GDPR &amp; Cancellazione Totale</h2>
          <p>In conformità con il GDPR, mantieni in ogni momento il controllo esclusivo dei tuoi dati locali. Ecco i tuoi 6 diritti:</p>
          <ul>
            <li><strong>1. Diritto di Accesso (Art. 15):</strong> Visualizzare in ogni momento tutti i conti, movimenti e dati del profilo salvati sul dispositivo.</li>
            <li><strong>2. Diritto di Rettifica (Art. 16):</strong> Modificare o correggere liberamente qualsiasi movimento, conto, categoria, saldo o dato personale.</li>
            <li><strong>3. Diritto alla Cancellazione / Oblio (Art. 17):</strong> Eliminare singoli elementi o cancellare definitivamente tutti i dati dalle impostazioni del dispositivo o disinstallando l'app.</li>
            <li><strong>4. Diritto di Limitazione (Art. 18):</strong> Disattivare o non utilizzare funzioni online opzionali (tassi FX, promemoria); l'app opera al 100% offline.</li>
            <li><strong>5. Diritto alla Portabilità (Art. 20):</strong> Esportare tutti i propri dati in qualsiasi momento nei formati <strong>.JSON, .CSV o .PDF</strong>.</li>
            <li><strong>6. Diritto di Opposizione (Art. 21):</strong> Nessuna profilazione, pubblicità o tracciamento; per segnalazioni o reclami scrivi a <a href="mailto:fpontedoro@gmail.com">fpontedoro@gmail.com</a>.</li>
          </ul>
        </div>
      `;

    printHtmlDocument({
      title,
      subtitle: 'Privacy Policy · Google Play Store & GDPR Compliance',
      contentHtml: sectionsHtml,
      language: viewLang,
      onFallback: savePrivacyPolicyPdfFallback,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[10050] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-slide-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-lg md:max-w-2xl w-full p-5 shadow-2xl relative max-h-[92vh] flex flex-col">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-xl transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2.5 pr-8 mb-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-white truncate">
              {isDe
                ? 'Datenschutzerklärung'
                : isEn
                  ? 'Privacy Policy'
                  : 'Privacy Policy & Sicurezza Dati'}
            </h3>
            <p className="text-[11px] text-slate-400 truncate">
              MyFinance Pro · Google Play Store Ready
            </p>
          </div>
        </div>

        {/* Language Quick Switcher */}
        <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-slate-950 border border-slate-800 mb-3">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 flex items-center gap-1">
            <Globe className="w-3 h-3 text-indigo-400" />
            <span>{isDe ? 'Sprache' : isEn ? 'Language' : 'Lingua'}</span>
          </span>
          <div className="flex items-center gap-1">
            {([
              { id: 'it', label: '🇮🇹 IT' },
              { id: 'en', label: '🇬🇧 EN' },
              { id: 'de', label: '🇩🇪 DE' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewLang(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  viewLang === opt.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto pr-1 space-y-3 flex-1 text-xs">
          {/* Google Play Console Public URL Card */}
          <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span>
                  {isDe
                    ? 'Öffentliche URL für Google Play Console'
                    : isEn
                      ? 'Public URL for Google Play Console'
                      : 'Link Pubblico per Google Play Console'}
                </span>
              </span>
              {isPublicHttpOrigin && (
                <a
                  href={`/privacy-policy.html?lang=${viewLang}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 underline"
                >
                  <span>{isDe ? 'Öffnen' : isEn ? 'Open' : 'Apri Pagina'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-xl p-2">
              <code className="text-[10px] font-mono text-slate-200 truncate flex-1 select-all">
                {publicPolicyUrl}
              </code>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold flex items-center gap-1 flex-shrink-0 transition active:scale-95"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                <span>
                  {copiedUrl
                    ? isDe
                      ? 'Kopiert'
                      : isEn
                        ? 'Copied'
                        : 'Copiato'
                    : isDe
                      ? 'Kopieren'
                      : isEn
                        ? 'Copy URL'
                        : 'Copia Link'}
                </span>
              </button>
            </div>
            <p className="text-[10px] text-indigo-200/80 leading-snug">
              {isDe
                ? 'Diese öffentliche Seite ist ohne Login erreichbar und erfüllt die Anforderungen von Google Play.'
                : isEn
                  ? 'This standalone page is accessible without app sign-in, ready for Play Console verification.'
                  : 'Questa pagina è accessibile pubblicamente anche senza login nell\'app, pronta per la verifica di Google Play Console.'}
            </p>
          </div>

          {/* 1. Titolare & Contatti */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {isDe
                  ? '1. Verantwortlicher & Kontakt'
                  : isEn
                    ? '1. Developer & Contact'
                    : '1. Titolare & Contatti'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isDe
                ? 'Entwickler: Federico Pontedoro · E-Mail: fpontedoro@gmail.com · Stand: 11.12.2026 (Smartphone, Tablet & Web).'
                : isEn
                  ? 'Developer: Federico Pontedoro · Email: fpontedoro@gmail.com · Updated: Dec 11, 2026 (Smartphone, Tablet & Web).'
                  : 'Sviluppatore e Titolare: Federico Pontedoro · Email: fpontedoro@gmail.com · Aggiornato: 11/12/2026 (Smartphone, Tablet & Web).'}
            </p>
          </div>

          {/* 2. Dati Salvati Localmente */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isDe
                  ? '2. 100% Lokale Speicherung & Eigene App-Ordner'
                  : isEn
                    ? '2. 100% Local Storage & Dedicated App Folders'
                    : '2. Archiviazione 100% Locale & Cartelle Dedicate'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isDe
                ? 'Konten, Buchungen, Kategorien, Budgets, Sparziele, Dauerbuchungen, Schulden/Forderungen, CSV/Excel-Importe (100% lokal im Speicher verarbeitet), Anzeige-Einstellungen (Sprache, Zoom 70–150%) und Ihr optionales Profil bleiben ausschließlich in LocalStorage, IndexedDB und der nativen Android-Sandbox (Directory.Data) – völlig getrennt vom Chrome-Verlauf. Exporte und Backups speichert die Android-App direkt in eigene Unterordner unter Documents/MyFinance_Pro/ (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). Passwort-Hash (SHA-256 mit Salt) & lokaler OTP-Reset; keine biometrischen Daten.'
                : isEn
                  ? 'All accounts, transactions, categories, budgets, goals, recurring schedules, debts/credits, CSV/Excel imports (parsed 100% locally in-memory), UI preferences (language, zoom 70–150%), and your optional local profile stay exclusively inside your device storage (LocalStorage, IndexedDB, and the private native Android Directory.Data sandbox), isolated from Chrome browsing history. On Android, backups, statements, and PDFs save automatically into dedicated Documents/MyFinance_Pro/ subfolders (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). Unlock password uses a salted SHA-256 hash with local OTP recovery; no biometric data collected.'
                  : 'Tutti i conti, movimenti, categorie, budget, obiettivi, scadenze, debiti/crediti, importazioni CSV/Excel (elaborate al 100% in locale), preferenze visive (lingua, zoom 70–150%) e il profilo locale restano esclusivamente nella memoria privata del tuo dispositivo (LocalStorage, IndexedDB e sandbox interna Android Directory.Data), completamente isolata da Chrome. Su Android backup, estratti conto, PDF ed export CSV vengono salvati nelle cartelle dedicate Documents/MyFinance_Pro/ (Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti). Password salvata come hash SHA-256 con salt e recupero OTP locale; nessun dato biometrico richiesto.'}
            </p>
          </div>

          {/* 3. Servizi Online Opzionali */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-indigo-400" />
              <span>
                {isDe
                  ? '3. Optionale Online-Funktionen & Lokaler Druck'
                  : isEn
                    ? '3. Optional Online Features & Local Printing'
                    : '3. Servizi Online Facoltativi & Stampa Locale'}
              </span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside leading-relaxed">
              <li>
                <strong className="text-white">
                  {isDe ? 'Wechselkurse:' : isEn ? 'FX Rates:' : 'Tassi di Cambio:'}
                </strong>{' '}
                {isDe
                  ? 'Anonyme Abfrage öffentlicher Kurse (EZB / Frankfurter & ExchangeRate-API) ohne personenbezogene Daten.'
                  : isEn
                    ? 'Anonymous read-only lookup of public ECB / Frankfurter & ExchangeRate-API exchange rates with zero personal data.'
                    : 'Chiamata anonima di sola lettura alle API pubbliche BCE / Frankfurter ed ExchangeRate-API (nessun dato personale inviato).'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? 'E-Mail, Auto-Backup & Druck:' : isEn ? 'Email, Auto-Backup & Print:' : 'Email, Auto-Backup & Stampa:'}
                </strong>{' '}
                {isDe
                  ? 'Nutzt Ihre lokale E-Mail-App (mailto:), lokalen OTP-Code, einen selbst hinterlegten Webhook, Ihre App-Ordner oder den lokalen Android-Druckdienst (PrintManager / A4-Vorschau).'
                  : isEn
                    ? 'Uses your local device email app (mailto:), local offline OTP recovery, a user-configured webhook, dedicated app folders, or native Android PrintManager / in-app A4 preview.'
                    : 'Utilizza l\'app email del dispositivo (mailto:), codice OTP locale, eventuale webhook configurato dall\'utente, cartelle dedicate sul telefono e stampa locale Android PrintManager / Anteprima A4.'}
              </li>
            </ul>
          </div>

          {/* 4. Permessi Dispositivo */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {isDe
                  ? '4. Geräteberechtigungen (Play Store Konform)'
                  : isEn
                    ? '4. Device Permissions (Play Store Compliant)'
                    : '4. Permessi Dispositivo (Conformità Play Store)'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isDe
                ? 'Dateizugriff und lokale Benachrichtigungen werden ausschließlich verwendet, wenn Sie CSV/Excel/JSON/PDF in Ihre App-Ordner importieren/exportieren oder Erinnerungen aktivieren. Keine Kamera-, Standort-/GPS-, Kontakt-, Anruflisten-, SMS- oder Biometrie-Zugriffe.'
                : isEn
                  ? 'File storage and local notifications are accessed only when you choose to import/export CSV/Excel/JSON/PDF backups into your app folders or enable reminders. Zero camera, GPS location, contacts, call log, SMS, or biometric permissions.'
                  : 'Accesso ai file e notifiche locali sono richiesti solo quando scegli di importare/esportare CSV, Excel, JSON o PDF nelle cartelle app dedicate oppure attivare i promemoria. Nessun accesso a fotocamera, posizione GPS, contatti, registro chiamate, SMS o impronta.'}
            </p>
          </div>

          {/* 5. Zero Pubblicità & Dichiarazione Finanziaria */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Ban className="w-3.5 h-3.5 text-rose-400" />
              <span>
                {isDe
                  ? '5. Keine Werbung, kein Tracking, keine KI & Finanzhinweis'
                  : isEn
                    ? '5. No Ads, No Tracking, No AI & Finance Disclosure'
                    : '5. Zero Pubblicità, Tracker, AI e Nota Finanziaria'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isDe
                ? 'Keine Werbebanner, keine KI-Profilbildung, kein Weiterverkauf von Daten. MyFinance Pro ist ein reines Budget-Werkzeug und bietet keine Kredite oder regulierte Finanzberatung an.'
                : isEn
                  ? 'No advertisements, no third-party tracking SDKs, no AI data collection, and no data selling. MyFinance Pro is purely a personal expense tracker and does not provide loans or regulated financial advice.'
                  : 'Nessun banner pubblicitario, nessun tracker di terze parti, nessuna profilazione AI, nessuna vendita di dati. MyFinance Pro è uno strumento personale di gestione spese e budget: non eroga prestiti né consulenza finanziaria regolamentata.'}
            </p>
          </div>

          {/* 6. I 6 Diritti GDPR & Cancellazione */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5 text-slate-300" />
              <span>
                {isDe
                  ? '6. Ihre 6 DSGVO-Rechte & Datenlöschung'
                  : isEn
                    ? '6. Your 6 GDPR Rights & Data Deletion'
                    : '6. I 6 Diritti GDPR & Cancellazione Totale'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isDe
                ? 'Gemäß DSGVO behalten Sie die volle Kontrolle über Ihre Daten:'
                : isEn
                  ? 'Under GDPR, you maintain full control over your local records:'
                  : 'In conformità al GDPR, mantieni sempre i tuoi 6 diritti sui dati locali:'}
            </p>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside leading-relaxed">
              <li>
                <strong className="text-white">
                  {isDe ? '1. Auskunft (Art. 15):' : isEn ? '1. Access (Art. 15):' : '1. Accesso (Art. 15):'}
                </strong>{' '}
                {isDe
                  ? 'Alle gespeicherten Daten jederzeit in der App einsehen.'
                  : isEn
                    ? 'View all stored accounts and records anytime.'
                    : 'Consultare in ogni momento tutti i dati salvati sul dispositivo.'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? '2. Berichtigung (Art. 16):' : isEn ? '2. Rectification (Art. 16):' : '2. Rettifica (Art. 16):'}
                </strong>{' '}
                {isDe
                  ? 'Konten, Buchungen und Profilangaben direkt bearbeiten.'
                  : isEn
                    ? 'Edit accounts, transactions, and profile entries anytime.'
                    : 'Modificare conti, movimenti e dati del profilo in qualsiasi momento.'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? '3. Löschung (Art. 17):' : isEn ? '3. Erasure (Art. 17):' : '3. Cancellazione / Oblio (Art. 17):'}
                </strong>{' '}
                {isDe
                  ? 'Alles dauerhaft über App-Daten löschen oder Deinstallation entfernen.'
                  : isEn
                    ? 'Permanently wipe everything by clearing app data or uninstalling.'
                    : 'Eliminare tutto definitivamente cancellando i dati app o disinstallando.'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? '4. Einschränkung (Art. 18):' : isEn ? '4. Restriction (Art. 18):' : '4. Limitazione (Art. 18):'}
                </strong>{' '}
                {isDe
                  ? 'Optionale Online-Funktionen jederzeit deaktiviert lassen.'
                  : isEn
                    ? 'Keep optional online FX lookups or alerts disabled.'
                    : 'Disattivare in ogni momento funzioni online facoltative e promemoria.'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? '5. Datenübertragbarkeit (Art. 20):' : isEn ? '5. Portability (Art. 20):' : '5. Portabilità (Art. 20):'}
                </strong>{' '}
                {isDe
                  ? 'Vollständiger Export als .JSON, .CSV oder .PDF.'
                  : isEn
                    ? 'Export all records anytime in .JSON, .CSV, or .PDF.'
                    : 'Esportare tutti i dati in formato .JSON, .CSV o .PDF.'}
              </li>
              <li>
                <strong className="text-white">
                  {isDe ? '6. Widerspruch (Art. 21):' : isEn ? '6. Objection (Art. 21):' : '6. Opposizione (Art. 21):'}
                </strong>{' '}
                {isDe
                  ? 'Kein Tracking/Werbung; Kontakt via fpontedoro@gmail.com.'
                  : isEn
                    ? 'Zero tracking/ads; contact fpontedoro@gmail.com.'
                    : 'Zero profilazione/pubblicità; contatta fpontedoro@gmail.com.'}
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrintPolicy}
            className="py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isDe ? 'Drucken / PDF' : isEn ? 'Print / PDF' : 'Stampa / PDF'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold transition shadow-lg shadow-indigo-600/25"
          >
            {isDe ? 'Schließen' : isEn ? 'Close' : 'Ho Capito / Chiudi'}
          </button>
        </div>
      </div>
    </div>
  );
};
