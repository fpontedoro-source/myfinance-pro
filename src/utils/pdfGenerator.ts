import { jsPDF } from 'jspdf';
import { Account, FxSettings, Goal, Transaction } from '../types/finance';
import { Language, MONTH_NAMES, getCategoryDisplayName } from './translations';
import { getCurrencyCode } from './formatters';
import { savePdfDocument } from './deviceStorage';
import {
  convertCurrencyAmount,
  DEFAULT_FX_SETTINGS,
  getAccountCurrencyCode,
} from './currencyExchange';
import { getTodayIsoDate } from './recurringScheduler';

export interface MonthlyReportData {
  accounts: Account[];
  balances: Record<string, number>;
  transactions: Transaction[];
  goals: Goal[];
  monthDate?: Date;
  language?: Language;
  fxSettings?: FxSettings;
}

export function formatPdfCurrency(amount: number): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${formatted} EUR`;
}

export function generateMonthlyReportPdf(data: MonthlyReportData): void {
  const lang: Language = data.language || 'it';
  const isDe = lang === 'de';
  const isEn = lang === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';

  const targetDate = data.monthDate || new Date();
  const year = targetDate.getFullYear();
  const monthIndex = targetDate.getMonth();
  const monthNames = MONTH_NAMES[lang] || MONTH_NAMES.it;
  const monthName = monthNames[monthIndex];
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  const fx = data.fxSettings || DEFAULT_FX_SETTINGS;
  const baseCurr = getCurrencyCode(fx.baseCurrency);

  // 1. Calcolo transazioni del mese (convertite in valuta base)
  const monthTransactions = data.transactions.filter((tx) =>
    tx.date.startsWith(monthKey)
  );

  let totalIncome = 0;
  let totalExpense = 0;
  const categoryExpenses: Record<string, { total: number; count: number }> = {};

  monthTransactions.forEach((tx) => {
    const rawAmt = Number(tx.amount) || 0;
    const txCurr = getAccountCurrencyCode(tx.account, data.accounts);
    const amt = convertCurrencyAmount(rawAmt, txCurr, baseCurr, fx.rates);
    if (tx.type === 'INCOME') {
      totalIncome += amt;
    } else if (tx.type === 'EXPENSE') {
      totalExpense += amt;
      const cat = tx.category || 'Altro';
      if (!categoryExpenses[cat]) {
        categoryExpenses[cat] = { total: 0, count: 0 };
      }
      categoryExpenses[cat].total += amt;
      categoryExpenses[cat].count += 1;
    }
  });

  const sortedCategories = Object.entries(categoryExpenses)
    .map(([category, info]) => ({
      category,
      total: info.total,
      count: info.count,
      percentage: totalExpense > 0 ? (info.total / totalExpense) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // 2. Calcolo Saldo Totale consolidato in valuta base
  const totalBalance = data.accounts.reduce((accSum, acc) => {
    const nativeBal = Number(data.balances[acc.id]) || 0;
    return accSum + convertCurrencyAmount(nativeBal, acc.currency, baseCurr, fx.rates);
  }, 0);
  const netMonthlySavings = totalIncome - totalExpense;
  const savingsRate =
    totalIncome > 0
      ? Math.max(0, Math.min(100, Math.round((netMonthlySavings / totalIncome) * 100)))
      : 0;

  // 3. Creazione Documento PDF (A4: 210 x 297 mm)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = margin;

  // Helper per footer
  const drawFooter = (pageNumber: number, totalPages: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184); // Slate 400
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, 283, pageWidth - margin, 283);

    doc.text(
      '© 2026 Federico Pontedoro. All rights reserved. • My Finance Pro · Android Mobile Edition.',
      margin,
      288
    );
    const pageText = isDe
      ? `Seite ${pageNumber} von ${totalPages}`
      : isEn
      ? `Page ${pageNumber} of ${totalPages}`
      : `Pagina ${pageNumber} di ${totalPages}`;
    doc.text(pageText, pageWidth - margin, 288, { align: 'right' });
  };

  // --- HEADER (Testata Bianca) ---
  doc.setFillColor(255, 255, 255); // Pure White Header
  doc.setDrawColor(226, 232, 240); // Slate 200 border
  doc.roundedRect(margin, cursorY, contentWidth, 26, 2.5, 2.5, 'FD');

  // Thin Indigo Accent Stripe + Bottom Divider
  doc.setFillColor(79, 70, 229); // Indigo 600
  doc.rect(margin, cursorY, 2.5, 26, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.6);
  doc.line(margin, cursorY + 26, pageWidth - margin, cursorY + 26);
  doc.setLineWidth(0.2);

  // Titolo App e Documento
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42); // Dark Slate 900
  doc.text('MYFINANCE PRO', margin + 6.5, cursorY + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(79, 70, 229); // Indigo 600
  const headerSubtitle = isDe
    ? `Monatlicher Finanzbericht: ${monthName.toUpperCase()} ${year}`
    : isEn
    ? `Monthly Financial Report: ${monthName.toUpperCase()} ${year}`
    : `Report Finanziario Mensile: ${monthName.toUpperCase()} ${year}`;
  doc.text(headerSubtitle, margin + 6.5, cursorY + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105); // Slate 600
  const now = new Date();
  const dateFormatted = now.toLocaleDateString(locale) + ' ' + now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const generatedText = isDe ? `Erstellt: ${dateFormatted}` : isEn ? `Generated: ${dateFormatted}` : `Generato: ${dateFormatted}`;
  const statusText = isDe ? 'Status: Lokal konsolidiert' : isEn ? 'Status: Locally consolidated' : 'Stato: Consolidato locale';
  doc.text(generatedText, pageWidth - margin - 4, cursorY + 9, {
    align: 'right',
  });
  doc.text(statusText, pageWidth - margin - 4, cursorY + 16.5, {
    align: 'right',
  });

  cursorY += 31;

  // --- SECTION 1: EXECUTIVE SUMMARY (4 Cards) ---
  const cardWidth = (contentWidth - 6) / 2;
  const cardHeight = 18;

  // Card 1: Saldo Totale Attuale
  doc.setFillColor(248, 250, 252); // Slate 50
  doc.setDrawColor(226, 232, 240); // Slate 200
  doc.roundedRect(margin, cursorY, cardWidth, cardHeight, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const card1Title = isDe ? 'GESAMTSALDO KONTEN' : isEn ? 'TOTAL ACCOUNTS BALANCE' : 'SALDO TOTALE CONTI';
  doc.text(card1Title, margin + 4, cursorY + 5.5);
  doc.setFontSize(11);
  doc.setTextColor(totalBalance >= 0 ? 15 : 225, totalBalance >= 0 ? 23 : 29, totalBalance >= 0 ? 42 : 72);
  doc.text(formatPdfCurrencyWithCode(totalBalance, baseCurr), margin + 4, cursorY + 13.5);

  // Card 2: Risparmio Netto del Mese
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin + cardWidth + 6, cursorY, cardWidth, cardHeight, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const card2Title = isDe
    ? `NETTOERSPARNIS (${monthName.toUpperCase()})`
    : isEn
    ? `NET SAVINGS (${monthName.toUpperCase()})`
    : `RISPARMIO NETTO (${monthName.toUpperCase()})`;
  doc.text(card2Title, margin + cardWidth + 10, cursorY + 5.5);
  doc.setFontSize(11);
  if (netMonthlySavings >= 0) {
    doc.setTextColor(16, 185, 129); // Emerald 500
  } else {
    doc.setTextColor(239, 68, 68); // Red 500
  }
  doc.text(`${netMonthlySavings >= 0 ? '+' : ''}${formatPdfCurrencyWithCode(netMonthlySavings, baseCurr)} (${savingsRate}%)`, margin + cardWidth + 10, cursorY + 13.5);

  cursorY += cardHeight + 3;

  // Card 3: Entrate del Mese
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, cursorY, cardWidth, cardHeight, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const card3Title = isDe ? 'EINNAHMEN DES MONATS' : isEn ? 'MONTHLY INCOME' : 'ENTRATE DEL MESE';
  doc.text(card3Title, margin + 4, cursorY + 5.5);
  doc.setFontSize(11);
  doc.setTextColor(16, 185, 129);
  doc.text(`+${formatPdfCurrencyWithCode(totalIncome, baseCurr)}`, margin + 4, cursorY + 13.5);

  // Card 4: Uscite del Mese
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin + cardWidth + 6, cursorY, cardWidth, cardHeight, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const card4Title = isDe ? 'AUSGABEN DES MONATS' : isEn ? 'MONTHLY EXPENSES' : 'USCITE DEL MESE';
  doc.text(card4Title, margin + cardWidth + 10, cursorY + 5.5);
  doc.setFontSize(11);
  doc.setTextColor(239, 68, 68);
  doc.text(`-${formatPdfCurrencyWithCode(totalExpense, baseCurr)}`, margin + cardWidth + 10, cursorY + 13.5);

  cursorY += cardHeight + 6;

  // --- SUB-SECTION: RIPARTIZIONE SALDI PER CONTO ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59); // Slate 800
  const sec1Heading = isDe ? '1. Saldenübersicht nach Konto' : isEn ? '1. Account Balance Breakdown' : '1. Dettaglio Saldo per Conto';
  doc.text(sec1Heading, margin, cursorY);
  cursorY += 3.5;

  // Table header for Accounts
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, cursorY, contentWidth, 6, 1, 1, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(isDe ? 'Konto' : isEn ? 'Account' : 'Conto', margin + 3, cursorY + 4.2);
  doc.text(isDe ? 'Verfügbarer Saldo' : isEn ? 'Available Balance' : 'Saldo Disponibile', pageWidth - margin - 3, cursorY + 4.2, { align: 'right' });
  cursorY += 7.5;

  data.accounts.forEach((acc) => {
    const bal = data.balances[acc.id] || 0;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(acc.name, margin + 3, cursorY);
    doc.setFont('helvetica', 'bold');
    doc.text(formatPdfCurrencyWithCode(bal, acc.currency), pageWidth - margin - 3, cursorY, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
    cursorY += 5;
  });

  cursorY += 4;

  // --- SECTION 2: SPESE PRINCIPALI PER CATEGORIA ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const sec2Heading = isDe
    ? `2. Hauptausgaben nach Kategorie (${monthName} ${year})`
    : isEn
    ? `2. Top Expenses by Category (${monthName} ${year})`
    : `2. Spese Principali per Categoria (${monthName} ${year})`;
  doc.text(sec2Heading, margin, cursorY);
  cursorY += 3.5;

  // Table header for Categories
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, cursorY, contentWidth, 6, 1, 1, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('#', margin + 3, cursorY + 4.2);
  doc.text(isDe ? 'Kategorie' : isEn ? 'Category' : 'Categoria', margin + 10, cursorY + 4.2);
  doc.text(isDe ? 'Buchungen' : isEn ? 'Transactions' : 'Movimenti', margin + 85, cursorY + 4.2);
  doc.text(isDe ? '% vom Gesamtbetrag' : isEn ? '% of Total' : '% sul Totale', margin + 120, cursorY + 4.2);
  doc.text(isDe ? 'Ausgegebener Betrag' : isEn ? 'Amount Spent' : 'Importo Speso', pageWidth - margin - 3, cursorY + 4.2, { align: 'right' });
  cursorY += 7.5;

  if (sortedCategories.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const noExpMsg = isDe
      ? `Keine Ausgaben im Monat ${monthName} ${year} erfasst.`
      : isEn
      ? `No expenses recorded in the month of ${monthName} ${year}.`
      : `Nessuna spesa registrata nel mese di ${monthName} ${year}.`;
    doc.text(noExpMsg, margin + 3, cursorY);
    cursorY += 6;
  } else {
    // Show top 8 categories or all
    const displayedCategories = sortedCategories.slice(0, 8);
    displayedCategories.forEach((item, index) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`${index + 1}`, margin + 3, cursorY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      const translatedCat = getCategoryDisplayName(item.category, lang);
      doc.text(translatedCat, margin + 10, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      const txUnit = isDe ? 'Buch.' : isEn ? 'tx' : 'mov.';
      doc.text(`${item.count} ${txUnit}`, margin + 85, cursorY);
      doc.text(`${item.percentage.toFixed(1)}%`, margin + 120, cursorY);

      // Mini progress bar in table
      const barX = margin + 135;
      const barW = 20;
      const progressW = Math.max(1, (barW * item.percentage) / 100);
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(barX, cursorY - 2.8, barW, 2.5, 0.5, 0.5, 'F');
      doc.setFillColor(99, 102, 241);
      doc.roundedRect(barX, cursorY - 2.8, progressW, 2.5, 0.5, 0.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(239, 68, 68);
      doc.text(`-${formatPdfCurrencyWithCode(item.total, baseCurr)}`, pageWidth - margin - 3, cursorY, {
        align: 'right',
      });

      doc.setDrawColor(241, 245, 249);
      doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
      cursorY += 5.2;
    });

    if (sortedCategories.length > 8) {
      const remainingTotal = sortedCategories
        .slice(8)
        .reduce((sum, c) => sum + c.total, 0);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      const remainingText = isDe
        ? `...weitere ${sortedCategories.length - 8} kleinere Kategorien: -${formatPdfCurrencyWithCode(remainingTotal, baseCurr)}`
        : isEn
        ? `...${sortedCategories.length - 8} more minor categories: -${formatPdfCurrencyWithCode(remainingTotal, baseCurr)}`
        : `...altre ${sortedCategories.length - 8} categorie minori: -${formatPdfCurrencyWithCode(remainingTotal, baseCurr)}`;
      doc.text(remainingText, margin + 10, cursorY);
      cursorY += 5;
    }
  }

  cursorY += 4;

  // --- SECTION 3: AVANZAMENTO OBIETTIVI DI RISPARMIO ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const sec3Heading = isDe
    ? '3. Fortschritt der Sparziele'
    : isEn
    ? '3. Savings Goals Progress'
    : '3. Stato di Avanzamento Obiettivi di Risparmio';
  doc.text(sec3Heading, margin, cursorY);
  cursorY += 3.5;

  // Table header for Goals
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, cursorY, contentWidth, 6, 1, 1, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(isDe ? 'Sparziel' : isEn ? 'Goal' : 'Obiettivo', margin + 3, cursorY + 4.2);
  doc.text(isDe ? 'Erreicht / Ziel' : isEn ? 'Reached / Target' : 'Raggiunto / Target', margin + 65, cursorY + 4.2);
  doc.text(isDe ? 'Fortschritt' : isEn ? 'Progress' : 'Avanzamento', margin + 115, cursorY + 4.2);
  doc.text(isDe ? 'Verbleibend' : isEn ? 'Remaining' : 'Rimanente', pageWidth - margin - 3, cursorY + 4.2, { align: 'right' });
  cursorY += 7.5;

  if (!data.goals || data.goals.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const noGoalsMsg = isDe ? 'Keine Sparziele eingerichtet.' : isEn ? 'No savings goals configured.' : 'Nessun obiettivo di risparmio impostato.';
    doc.text(noGoalsMsg, margin + 3, cursorY);
    cursorY += 6;
  } else {
    data.goals.forEach((goal) => {
      const cur = Math.max(0, goal.current || 0);
      const tar = Math.max(1, goal.target || 1);
      const pct = Math.min(100, Math.round((cur / tar) * 100));
      const remaining = Math.max(0, tar - cur);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(goal.title, margin + 3, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`${formatPdfCurrencyWithCode(cur, baseCurr)} / ${formatPdfCurrencyWithCode(tar, baseCurr)}`, margin + 65, cursorY);

      // Progress bar
      const pBarX = margin + 115;
      const pBarW = 32;
      const pBarFilled = Math.max(1, (pBarW * pct) / 100);
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(pBarX, cursorY - 2.8, pBarW, 3, 0.7, 0.7, 'F');

      // Color progress based on completion
      if (pct >= 100) {
        doc.setFillColor(16, 185, 129); // Emerald
      } else if (pct >= 50) {
        doc.setFillColor(99, 102, 241); // Indigo
      } else {
        doc.setFillColor(245, 158, 11); // Amber
      }
      doc.roundedRect(pBarX, cursorY - 2.8, pBarFilled, 3, 0.7, 0.7, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`${pct}%`, pBarX + pBarW + 3, cursorY);

      // Remaining
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(remaining === 0 ? 16 : 100, remaining === 0 ? 185 : 116, remaining === 0 ? 129 : 139);
      const completedWord = isDe ? 'ERFÜLLT' : isEn ? 'COMPLETED' : 'COMPLETATO';
      doc.text(
        remaining === 0 ? completedWord : `${formatPdfCurrencyWithCode(remaining, baseCurr)}`,
        pageWidth - margin - 3,
        cursorY,
        { align: 'right' }
      );

      doc.setDrawColor(241, 245, 249);
      doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
      cursorY += 5.4;
    });
  }

  // --- FOOTER ON PAGE 1 ---
  drawFooter(1, 1);

  // 4. Save into dedicated Report_PDF folder
  const fileName = `Report_MyFinance_${monthName}_${year}.pdf`;
  savePdfDocument(doc, fileName, { folder: 'reports' });
}

export interface StatementPdfOptions {
  transactions: Transaction[];
  accounts: Account[];
  accountLabel?: string;
  periodLabel?: string;
  searchLabel?: string;
  language?: Language;
  fxSettings?: FxSettings;
  summaryCurrency?: string;
}

export function generateTransactionsStatementPdf({
  transactions,
  accounts,
  accountLabel = 'Tutti i conti',
  periodLabel = 'Tutti i movimenti',
  searchLabel,
  language = 'it',
  fxSettings = DEFAULT_FX_SETTINGS,
  summaryCurrency,
}: StatementPdfOptions): void {
  const isDe = language === 'de';
  const isEn = language === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';
  const targetCurrency = getCurrencyCode(summaryCurrency || fxSettings.baseCurrency);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = margin;
  let currentPage = 1;

  // Calcolo totali convertiti nella valuta riepilogo
  let totalIncome = 0;
  let totalExpense = 0;
  let txCount = 0;

  transactions.forEach((tx) => {
    const rawAmt = Number(tx.amount) || 0;
    const txCurr = getAccountCurrencyCode(
      tx.type === 'TRANSFER' ? tx.fromAccount || tx.account : tx.account,
      accounts
    );
    const amt = convertCurrencyAmount(rawAmt, txCurr, targetCurrency, fxSettings.rates);
    if (tx.type === 'INCOME') totalIncome += amt;
    else if (tx.type === 'EXPENSE') totalExpense += amt;
    txCount++;
  });

  const netBalance = totalIncome - totalExpense;

  const drawHeaderBanner = () => {
    // White Header Banner (Testata Bianca)
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, contentWidth, 24, 2.5, 2.5, 'FD');
    doc.setFillColor(79, 70, 229);
    doc.rect(margin, cursorY, 2.5, 24, 'F');
    doc.setDrawColor(79, 70, 229);
    doc.setLineWidth(0.6);
    doc.line(margin, cursorY + 24, pageWidth - margin, cursorY + 24);
    doc.setLineWidth(0.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    const mainTitle = isDe
      ? 'MYFINANCE PRO - KONTOAUSZUG'
      : isEn
      ? 'MYFINANCE PRO - ACCOUNT STATEMENT'
      : 'MYFINANCE PRO - ESTRATTO CONTO';
    doc.text(mainTitle, margin + 6.5, cursorY + 8.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(79, 70, 229);
    const filterPrefix = isDe ? 'Filter' : isEn ? 'Filter' : 'Filtro';
    const periodPrefix = isDe ? 'Zeitraum' : isEn ? 'Period' : 'Periodo';
    const searchPrefix = isDe ? 'Suche' : isEn ? 'Search' : 'Ricerca';
    const filterInfo = `${filterPrefix}: ${accountLabel} • ${periodPrefix}: ${periodLabel}${
      searchLabel ? ` • ${searchPrefix}: "${searchLabel}"` : ''
    }`;
    doc.text(filterInfo, margin + 6.5, cursorY + 15.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const now = new Date();
    const dateFormatted = now.toLocaleDateString(locale) + ' ' + now.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
    const generatedPrefix = isDe ? 'Erstellt' : isEn ? 'Generated' : 'Generato';
    const txCountPrefix = isDe ? 'Buchungen gesamt' : isEn ? 'Total Transactions' : 'Totale Movimenti';
    doc.text(
      `${generatedPrefix}: ${dateFormatted}`,
      pageWidth - margin - 4,
      cursorY + 8.5,
      { align: 'right' }
    );
    doc.text(`${txCountPrefix}: ${txCount}`, pageWidth - margin - 4, cursorY + 15.5, {
      align: 'right',
    });

    cursorY += 29;
  };

  const drawSummaryCards = () => {
    const cardW = (contentWidth - 6) / 3;
    const cardH = 14;

    // Card 1: Entrate
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, cardW, cardH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(isDe ? 'GESAMTEINNAHMEN (+)' : isEn ? 'TOTAL INCOME (+)' : 'TOTALE ENTRATE (+)', margin + 3, cursorY + 4.5);
    doc.setFontSize(9.5);
    doc.setTextColor(16, 185, 129);
    doc.text(`+${formatPdfCurrencyWithCode(totalIncome, targetCurrency)}`, margin + 3, cursorY + 11);

    // Card 2: Uscite
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin + cardW + 3, cursorY, cardW, cardH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(isDe ? 'GESAMTAUSGABEN (-)' : isEn ? 'TOTAL EXPENSES (-)' : 'TOTALE USCITE (-)', margin + cardW + 6, cursorY + 4.5);
    doc.setFontSize(9.5);
    doc.setTextColor(239, 68, 68);
    doc.text(`-${formatPdfCurrencyWithCode(totalExpense, targetCurrency)}`, margin + cardW + 6, cursorY + 11);

    // Card 3: Saldo Netto
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin + (cardW + 3) * 2, cursorY, cardW, cardH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(isDe ? 'NETTOSALDO ZEITRAUM' : isEn ? 'PERIOD NET BALANCE' : 'SALDO NETTO PERIODO', margin + (cardW + 3) * 2 + 3, cursorY + 4.5);
    doc.setFontSize(9.5);
    if (netBalance >= 0) {
      doc.setTextColor(16, 185, 129);
    } else {
      doc.setTextColor(239, 68, 68);
    }
    doc.text(
      `${netBalance >= 0 ? '+' : ''}${formatPdfCurrencyWithCode(netBalance, targetCurrency)}`,
      margin + (cardW + 3) * 2 + 3,
      cursorY + 11
    );

    cursorY += cardH + 5;
  };

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, cursorY, contentWidth, 6, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(isDe ? 'Datum' : isEn ? 'Date' : 'Data', margin + 3, cursorY + 4.2);
    doc.text(isDe ? 'Beschreibung / Notizen' : isEn ? 'Description / Notes' : 'Descrizione / Note', margin + 25, cursorY + 4.2);
    doc.text(isDe ? 'Konto' : isEn ? 'Account' : 'Conto', margin + 95, cursorY + 4.2);
    doc.text(isDe ? 'Kategorie' : isEn ? 'Category' : 'Categoria', margin + 130, cursorY + 4.2);
    doc.text(isDe ? 'Betrag' : isEn ? 'Amount' : 'Importo', pageWidth - margin - 3, cursorY + 4.2, { align: 'right' });
    cursorY += 7.5;
  };

  // Helper Footer
  const drawPageFooter = (pNum: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    doc.text('© 2026 Federico Pontedoro. All rights reserved. • My Finance Pro · Android Mobile Edition.', margin, pageHeight - 9);
    const pText = isDe ? `Seite ${pNum}` : isEn ? `Page ${pNum}` : `Pagina ${pNum}`;
    doc.text(pText, pageWidth - margin, pageHeight - 9, { align: 'right' });
  };

  // Disegna prima pagina
  drawHeaderBanner();
  drawSummaryCards();
  drawTableHeader();

  if (transactions.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const noTx = isDe
      ? 'Keine Buchungen für die ausgewählten Filter gefunden.'
      : isEn
      ? 'No transactions match the selected filters.'
      : 'Nessun movimento corrisponde ai filtri selezionati.';
    doc.text(noTx, margin + 3, cursorY + 5);
  } else {
    transactions.forEach((tx) => {
      // Controllo salto pagina
      if (cursorY > pageHeight - 22) {
        drawPageFooter(currentPage);
        doc.addPage();
        currentPage++;
        cursorY = margin;
        drawTableHeader();
      }

      const isExpense = tx.type === 'EXPENSE';
      const isTransfer = tx.type === 'TRANSFER';

      // Data
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(tx.date, margin + 3, cursorY);

      // Descrizione (troncata se troppo lunga)
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      let desc = tx.description;
      if (desc.length > 36) desc = desc.substring(0, 34) + '...';
      doc.text(desc, margin + 25, cursorY);

      // Conto
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const accText = isTransfer
        ? `${tx.fromAccount || ''} -> ${tx.toAccount || ''}`
        : tx.account || '-';
      let accTrunc = accText;
      if (accTrunc.length > 18) accTrunc = accTrunc.substring(0, 16) + '..';
      doc.text(accTrunc, margin + 95, cursorY);

      // Categoria (localizzata)
      doc.setTextColor(100, 116, 139);
      const rawCat = tx.category || '-';
      let catText = rawCat !== '-' ? getCategoryDisplayName(rawCat, language) : '-';
      if (catText.length > 18) catText = catText.substring(0, 16) + '..';
      doc.text(catText, margin + 130, cursorY);

      // Importo
      doc.setFont('helvetica', 'bold');
      if (isExpense) {
        doc.setTextColor(239, 68, 68);
      } else if (isTransfer) {
        doc.setTextColor(99, 102, 241);
      } else {
        doc.setTextColor(16, 185, 129);
      }
      const sign = isExpense ? '-' : isTransfer ? '~ ' : '+';
      const txCurr = getAccountCurrencyCode(isTransfer ? tx.fromAccount : tx.account, accounts);
      doc.text(
        `${sign}${formatPdfCurrencyWithCode(tx.amount, txCurr)}`,
        pageWidth - margin - 3,
        cursorY,
        { align: 'right' }
      );

      // Linea divisoria leggera
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
      cursorY += 5.2;
    });
  }

  // Footer sull'ultima pagina
  drawPageFooter(currentPage);

  const cleanDate = getTodayIsoDate();
  const filePrefix = isDe ? 'Kontoauszug_MyFinance' : isEn ? 'Account_Statement_MyFinance' : 'Estratto_Conto_MyFinance';
  savePdfDocument(doc, `${filePrefix}_${cleanDate}.pdf`, { folder: 'statements' });
}

export function generateAccountsBalancePdf(
  accounts: Account[],
  balances: Record<string, number>,
  language: Language = 'it',
  fxSettings: FxSettings = DEFAULT_FX_SETTINGS
): void {
  const isDe = language === 'de';
  const isEn = language === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';
  const baseCurr = getCurrencyCode(fxSettings.baseCurrency);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = margin;

  // White Header Banner (Testata Bianca)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, 24, 2.5, 2.5, 'FD');
  doc.setFillColor(79, 70, 229);
  doc.rect(margin, cursorY, 2.5, 24, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.6);
  doc.line(margin, cursorY + 24, pageWidth - margin, cursorY + 24);
  doc.setLineWidth(0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const bannerTitle = isDe
    ? 'MYFINANCE PRO - KONTOSTÄNDE & VERMÖGENSÜBERSICHT'
    : isEn
    ? 'MYFINANCE PRO - NET WORTH & ACCOUNT BALANCES'
    : 'MYFINANCE PRO - SITUAZIONE PATRIMONIALE CONTI';
  doc.text(bannerTitle, margin + 6.5, cursorY + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(79, 70, 229);
  const subBanner = isDe
    ? 'Konsolidierte Übersicht der Salden und Verfügbarkeiten'
    : isEn
    ? 'Consolidated Summary of Balances and Funds'
    : 'Riepilogo Consolidato Saldi e Disponibilità';
  doc.text(subBanner, margin + 6.5, cursorY + 16.5);

  const totalBalance = accounts.reduce((sum, acc) => {
    const bal = Number(balances[acc.id]) || 0;
    return sum + convertCurrencyAmount(bal, acc.currency, baseCurr, fxSettings.rates);
  }, 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const now = new Date();
  const dateFormatted = now.toLocaleDateString(locale) + ' ' + now.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
  const datePrefix = isDe ? 'Datum' : isEn ? 'Date' : 'Data';
  const totalAccPrefix = isDe ? 'Konten gesamt' : isEn ? 'Total Accounts' : 'Totale Conti';
  doc.text(
    `${datePrefix}: ${dateFormatted}`,
    pageWidth - margin - 4,
    cursorY + 9,
    { align: 'right' }
  );
  doc.text(`${totalAccPrefix}: ${accounts.length}`, pageWidth - margin - 4, cursorY + 16.5, {
    align: 'right',
  });

  cursorY += 29;

  // Banner Saldo Complessivo
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const netWorthTitle = isDe
    ? 'KONSOLIDIERTES GESAMTVERMÖGEN'
    : isEn
    ? 'TOTAL CONSOLIDATED NET WORTH'
    : 'PATRIMONIO TOTALE CONSOLIDATO';
  doc.text(netWorthTitle, margin + 5, cursorY + 6);
  doc.setFontSize(14);
  doc.setTextColor(totalBalance >= 0 ? 15 : 225, totalBalance >= 0 ? 23 : 29, totalBalance >= 0 ? 42 : 72);
  doc.text(formatPdfCurrencyWithCode(totalBalance, baseCurr), margin + 5, cursorY + 15);

  cursorY += 26;

  // Table Header
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, cursorY, contentWidth, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(isDe ? 'Kontoname' : isEn ? 'Account Name' : 'Nome Conto', margin + 4, cursorY + 4.8);
  doc.text(isDe ? 'Typ' : isEn ? 'Type' : 'Tipologia', margin + 85, cursorY + 4.8);
  doc.text(isDe ? 'Verfügbarer Saldo' : isEn ? 'Available Balance' : 'Saldo Disponibile', pageWidth - margin - 4, cursorY + 4.8, { align: 'right' });
  cursorY += 9;

  accounts.forEach((acc) => {
    const bal = balances[acc.id] || 0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(acc.name, margin + 4, cursorY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const defaultAccType = isDe ? 'Standardkonto' : isEn ? 'Standard Account' : 'Conto Standard';
    doc.text(acc.type || defaultAccType, margin + 85, cursorY);

    doc.setFont('helvetica', 'bold');
    if (bal >= 0) {
      doc.setTextColor(16, 185, 129);
    } else {
      doc.setTextColor(239, 68, 68);
    }
    doc.text(formatPdfCurrencyWithCode(bal, acc.currency), pageWidth - margin - 4, cursorY, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.line(margin, cursorY + 2.2, pageWidth - margin, cursorY + 2.2);
    cursorY += 6.5;
  });

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 283, pageWidth - margin, 283);
  doc.text('© 2026 Federico Pontedoro. All rights reserved. • My Finance Pro · Android Mobile Edition.', margin, 288);
  doc.text(isDe ? 'Seite 1 von 1' : isEn ? 'Page 1 of 1' : 'Pagina 1 di 1', pageWidth - margin, 288, { align: 'right' });

  const cleanDate = getTodayIsoDate();
  const filePrefix = isDe ? 'Kontostaende_MyFinance' : isEn ? 'Accounts_Balance_MyFinance' : 'Situazione_Conti_MyFinance';
  savePdfDocument(doc, `${filePrefix}_${cleanDate}.pdf`, { folder: 'reports' });
}

export function formatPdfCurrencyWithCode(amount: number, currencyOrCode?: string): string {
  const code = getCurrencyCode(currencyOrCode);
  const isNegative = amount < 0;
  const abs = Math.abs(Number(amount) || 0);
  const formatted = abs.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${formatted} ${code}`;
}

export interface MonthlyStatementPdfInput {
  monthKey: string; // YYYY-MM
  accounts: Account[];
  balances: Record<string, number>;
  transactions: Transaction[];
  goals?: Goal[];
  holderName?: string;
  holderEmail?: string;
  language?: Language;
}

export async function buildMonthlyStatementPdfFile(
  input: MonthlyStatementPdfInput
): Promise<{
  file: File;
  fileName: string;
  blob: Blob;
  base64: string;
}> {
  const lang: Language = input.language || 'it';
  const isDe = lang === 'de';
  const isEn = lang === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';

  const [yearStr, monthStr] = input.monthKey.split('-');
  const year = parseInt(yearStr || String(new Date().getFullYear()), 10);
  const monthIdx = Math.max(0, Math.min(11, parseInt(monthStr || '1', 10) - 1));
  const monthNames = MONTH_NAMES[lang] || MONTH_NAMES.it;
  const monthName = monthNames[monthIdx];
  const monthLabel = `${monthName} ${year}`;

  const getTxCurrency = (tx: Transaction): string => {
    const accKey = tx.type === 'TRANSFER' ? tx.fromAccount : tx.account;
    const matched = input.accounts.find((a) => a.id === accKey || a.name === accKey);
    return getCurrencyCode(matched?.currency);
  };

  const monthTransactions = input.transactions
    .filter((tx) => tx.date.startsWith(input.monthKey))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Multi-currency totals for the selected month + current account balances
  const currencyMap: Record<
    string,
    { income: number; expense: number; net: number; balance: number }
  > = {};

  const ensureCurrencyBucket = (code: string) => {
    if (!currencyMap[code]) {
      currencyMap[code] = { income: 0, expense: 0, net: 0, balance: 0 };
    }
    return currencyMap[code];
  };

  input.accounts.forEach((acc) => {
    const code = getCurrencyCode(acc.currency);
    const bucket = ensureCurrencyBucket(code);
    bucket.balance += Number(input.balances[acc.id] ?? 0);
  });

  monthTransactions.forEach((tx) => {
    const amt = Number(tx.amount) || 0;
    const code = getTxCurrency(tx);
    const bucket = ensureCurrencyBucket(code);
    if (tx.type === 'INCOME') {
      bucket.income += amt;
      bucket.net += amt;
    } else if (tx.type === 'EXPENSE') {
      bucket.expense += amt;
      bucket.net -= amt;
    }
  });

  const activeCurrencies = Object.keys(currencyMap);
  if (activeCurrencies.length === 0) {
    ensureCurrencyBucket('EUR');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = margin;
  let currentPage = 1;

  const drawFooter = (pageNum: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, 283, pageWidth - margin, 283);
    doc.text(
      '© 2026 Federico Pontedoro. All rights reserved. • My Finance Pro · Estratto Conto Mensile',
      margin,
      288
    );
    const pgLabel = isDe ? `Seite ${pageNum}` : isEn ? `Page ${pageNum}` : `Pagina ${pageNum}`;
    doc.text(pgLabel, pageWidth - margin, 288, { align: 'right' });
  };

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > 274) {
      drawFooter(currentPage);
      doc.addPage();
      currentPage += 1;
      cursorY = margin;
    }
  };

  // White Header Banner (Testata Bianca)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, 28, 2.5, 2.5, 'FD');
  doc.setFillColor(79, 70, 229);
  doc.rect(margin, cursorY, 2.5, 28, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.6);
  doc.line(margin, cursorY + 28, pageWidth - margin, cursorY + 28);
  doc.setLineWidth(0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const titleText = isDe
    ? 'MONATLICHER KONTOAUSZUG'
    : isEn
      ? 'MONTHLY ACCOUNT STATEMENT'
      : 'ESTRATTO CONTO MENSILE';
  doc.text(`MYFINANCE PRO - ${titleText}`, margin + 6.5, cursorY + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(79, 70, 229);
  doc.text(
    `${isDe ? 'Zeitraum' : isEn ? 'Period' : 'Periodo di riferimento'}: ${monthLabel}`,
    margin + 6.5,
    cursorY + 15.5
  );

  if (input.holderName || input.holderEmail) {
    const holderStr = [input.holderName, input.holderEmail].filter(Boolean).join(' • ');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${isDe ? 'Kontoinhaber' : isEn ? 'Account Holder' : 'Titolare'}: ${holderStr}`,
      margin + 6.5,
      cursorY + 22.5
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${isDe ? 'Erstellt am' : isEn ? 'Issued' : 'Emesso'}: ${new Date().toLocaleDateString(locale)}`,
    pageWidth - margin - 4,
    cursorY + 9,
    { align: 'right' }
  );
  doc.text(
    `${monthTransactions.length} ${isDe ? 'Buchungen' : isEn ? 'transactions' : 'movimenti'}`,
    pageWidth - margin - 4,
    cursorY + 15.5,
    { align: 'right' }
  );

  cursorY += 34;

  // Section 1: Summary by Currency
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isDe
      ? '1. MONATLICHE ZUSAMMENFASSUNG NACH WÄHRUNG'
      : isEn
        ? '1. MONTHLY SUMMARY BY CURRENCY'
        : '1. RIEPILOGO MENSILE PER VALUTA',
    margin,
    cursorY
  );
  cursorY += 4;

  Object.entries(currencyMap).forEach(([currCode, stats]) => {
    ensureSpace(18);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, contentWidth, 14, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(79, 70, 229);
    doc.text(currCode, margin + 4, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${isDe ? 'Einnahmen' : isEn ? 'Income' : 'Entrate'}: ${formatPdfCurrencyWithCode(stats.income, currCode)}`,
      margin + 22,
      cursorY + 5.5
    );
    doc.text(
      `${isDe ? 'Ausgaben' : isEn ? 'Expenses' : 'Uscite'}: ${formatPdfCurrencyWithCode(stats.expense, currCode)}`,
      margin + 75,
      cursorY + 5.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(stats.net >= 0 ? 16 : 225, stats.net >= 0 ? 185 : 29, stats.net >= 0 ? 129 : 72);
    doc.text(
      `${isDe ? 'Netto' : isEn ? 'Net' : 'Saldo Mese'}: ${stats.net >= 0 ? '+' : ''}${formatPdfCurrencyWithCode(stats.net, currCode)}`,
      margin + 22,
      cursorY + 11
    );

    doc.setTextColor(15, 23, 42);
    doc.text(
      `${isDe ? 'Aktueller Kontostand' : isEn ? 'Current Balance' : 'Saldo Conti Attuale'}: ${formatPdfCurrencyWithCode(stats.balance, currCode)}`,
      pageWidth - margin - 4,
      cursorY + 11,
      { align: 'right' }
    );

    cursorY += 16.5;
  });

  cursorY += 3;

  // Section 2: Accounts Overview
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isDe
      ? '2. SALDEN DER KONTEN'
      : isEn
        ? '2. ACCOUNT BALANCES'
        : '2. SITUAZIONE CONTI',
    margin,
    cursorY
  );
  cursorY += 4;

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, cursorY, contentWidth, 6.5, 1, 1, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(isDe ? 'Konto' : isEn ? 'Account' : 'Conto', margin + 3, cursorY + 4.5);
  doc.text(isDe ? 'Typ' : isEn ? 'Type' : 'Tipologia', margin + 78, cursorY + 4.5);
  doc.text(isDe ? 'Währung' : isEn ? 'Currency' : 'Valuta', margin + 122, cursorY + 4.5);
  doc.text(isDe ? 'Saldo' : isEn ? 'Balance' : 'Saldo', pageWidth - margin - 3, cursorY + 4.5, { align: 'right' });
  cursorY += 8.5;

  input.accounts.forEach((acc) => {
    ensureSpace(8);
    const bal = Number(input.balances[acc.id] ?? 0);
    const code = getCurrencyCode(acc.currency);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(acc.name.slice(0, 32), margin + 3, cursorY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text((acc.type || '-').slice(0, 20), margin + 78, cursorY);
    doc.text(code, margin + 122, cursorY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(bal >= 0 ? 16 : 225, bal >= 0 ? 185 : 29, bal >= 0 ? 129 : 72);
    doc.text(formatPdfCurrencyWithCode(bal, code), pageWidth - margin - 3, cursorY, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
    cursorY += 5.5;
  });

  cursorY += 5;

  // Section 3: Monthly Transactions
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isDe
      ? `3. BUCHUNGEN IM MONAT (${monthTransactions.length})`
      : isEn
        ? `3. MONTHLY TRANSACTIONS (${monthTransactions.length})`
        : `3. DETTAGLIO MOVIMENTI DEL MESE (${monthTransactions.length})`,
    margin,
    cursorY
  );
  cursorY += 4;

  const drawTxHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, cursorY, contentWidth, 6.5, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(isDe ? 'Datum' : isEn ? 'Date' : 'Data', margin + 3, cursorY + 4.5);
    doc.text(isDe ? 'Beschreibung' : isEn ? 'Description' : 'Descrizione', margin + 25, cursorY + 4.5);
    doc.text(isDe ? 'Konto' : isEn ? 'Account' : 'Conto', margin + 92, cursorY + 4.5);
    doc.text(isDe ? 'Kategorie' : isEn ? 'Category' : 'Categoria', margin + 125, cursorY + 4.5);
    doc.text(isDe ? 'Betrag' : isEn ? 'Amount' : 'Importo', pageWidth - margin - 3, cursorY + 4.5, { align: 'right' });
    cursorY += 8.5;
  };

  if (monthTransactions.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      isDe
        ? 'Keine Buchungen für diesen Monat gefunden.'
        : isEn
          ? 'No transactions recorded for this month.'
          : 'Nessun movimento registrato per questo mese.',
      margin + 3,
      cursorY + 4
    );
    cursorY += 10;
  } else {
    drawTxHeader();
    monthTransactions.forEach((tx) => {
      if (cursorY > 272) {
        drawFooter(currentPage);
        doc.addPage();
        currentPage += 1;
        cursorY = margin;
        drawTxHeader();
      }

      const isExpense = tx.type === 'EXPENSE';
      const isTransfer = tx.type === 'TRANSFER';
      const code = getTxCurrency(tx);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(tx.date, margin + 3, cursorY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      let desc = tx.description || '-';
      if (desc.length > 34) desc = desc.slice(0, 32) + '..';
      doc.text(desc, margin + 25, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const accLabel = isTransfer
        ? `${tx.fromAccount || ''}->${tx.toAccount || ''}`
        : tx.account || '-';
      doc.text(accLabel.length > 16 ? accLabel.slice(0, 14) + '..' : accLabel, margin + 92, cursorY);

      doc.setTextColor(100, 116, 139);
      const catLabel = tx.category ? getCategoryDisplayName(tx.category, lang) : '-';
      doc.text(catLabel.length > 16 ? catLabel.slice(0, 14) + '..' : catLabel, margin + 125, cursorY);

      doc.setFont('helvetica', 'bold');
      if (isExpense) doc.setTextColor(225, 29, 72);
      else if (isTransfer) doc.setTextColor(99, 102, 241);
      else doc.setTextColor(16, 185, 129);

      const sign = isExpense ? '-' : isTransfer ? '~ ' : '+';
      doc.text(
        `${sign}${formatPdfCurrencyWithCode(tx.amount, code)}`,
        pageWidth - margin - 3,
        cursorY,
        { align: 'right' }
      );

      doc.setDrawColor(241, 245, 249);
      doc.line(margin, cursorY + 1.8, pageWidth - margin, cursorY + 1.8);
      cursorY += 5.2;
    });
  }

  drawFooter(currentPage);

  const safePrefix = isDe
    ? 'Kontoauszug_MyFinance'
    : isEn
      ? 'Monthly_Statement_MyFinance'
      : 'Estratto_Conto_MyFinance';
  const fileName = `${safePrefix}_${input.monthKey}.pdf`;
  const blob = doc.output('blob');
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : '';
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { file, fileName, blob, base64 };
}

export function buildAppIntroPdfDocument(language: Language = 'it'): {
  doc: jsPDF;
  fileName: string;
} {
  const lang: Language = language || 'it';
  const isDe = lang === 'de';
  const isEn = lang === 'en';
  const locale = isDe ? 'de-DE' : isEn ? 'en-US' : 'it-IT';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = margin;

  const drawFooter = (pageNum: number, totalPages: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    doc.text(
      '(c) 2026 Federico Pontedoro - MyFinance Pro · Smartphone, Tablet & Android Edition',
      margin,
      pageHeight - 9
    );
    const pgLabel = isDe
      ? `Seite ${pageNum} von ${totalPages}`
      : isEn
        ? `Page ${pageNum} of ${totalPages}`
        : `Pagina ${pageNum} di ${totalPages}`;
    doc.text(pgLabel, pageWidth - margin, pageHeight - 9, { align: 'right' });
  };

  const drawSectionHeader = (title: string) => {
    doc.setFillColor(238, 242, 255); // Indigo 50
    doc.roundedRect(margin, cursorY, contentWidth, 7.5, 1.5, 1.5, 'F');
    doc.setFillColor(79, 70, 229); // Indigo 600 accent bar
    doc.rect(margin, cursorY, 2.5, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(title, margin + 5.5, cursorY + 5.2);
    cursorY += 11;
  };

  const drawParagraph = (text: string, fontSize = 8.5, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, contentWidth - 2);
    doc.text(lines, margin + 1, cursorY);
    cursorY += lines.length * (fontSize * 0.45) + 2;
  };

  // ==================== PAGE 1 ====================
  // White Header Banner (Testata Bianca)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, 32, 2.5, 2.5, 'FD');
  doc.setFillColor(79, 70, 229);
  doc.rect(margin, cursorY, 3, 32, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.6);
  doc.line(margin, cursorY + 32, pageWidth - margin, cursorY + 32);
  doc.setLineWidth(0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('MYFINANCE PRO', margin + 7, cursorY + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(
    isDe
      ? 'Einführung & Kurzanleitung (Smartphone, Tablet & Web)'
      : isEn
        ? 'Introduction & Quick Start Guide (Smartphone, Tablet & Web)'
        : 'Introduzione & Guida Rapida (Smartphone, Tablet & Web)',
    margin + 7,
    cursorY + 18.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    isDe
      ? 'Persönliche Finanzverwaltung · 100% Lokal, Ohne KI & Mehrsprachig (IT/DE/EN)'
      : isEn
        ? 'Personal Finance App · 100% Local, Zero AI & Multilingual (IT/DE/EN)'
        : 'Finanza Personale · 100% Locale, Zero AI & Multilingua (IT/DE/EN)',
    margin + 7,
    cursorY + 25.5
  );

  doc.setFontSize(7.5);
  doc.text(
    `${isDe ? 'Stand' : isEn ? 'Edition' : 'Edizione'}: ${new Date().toLocaleDateString(locale)}`,
    pageWidth - margin - 4,
    cursorY + 11,
    { align: 'right' }
  );
  doc.text('v2.0.1 Pro', pageWidth - margin - 4, cursorY + 18, { align: 'right' });

  cursorY += 37;

  // Welcome Intro Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  const welcomeText = isDe
    ? 'MyFinance Pro passt sich automatisch an Smartphone und Tablet an: Kontostände in mehreren Währungen, Monatsend-Prognosen, Budget-Warnungen, automatische Regeln, lokaler CSV/Excel-Import, Saldenabgleich und A4-PDF-Berichte. Alle Daten bleiben geschützt auf Ihrem Gerät – 100% offline, ohne Cloud-Server und ohne KI.'
    : isEn
      ? 'MyFinance Pro adapts automatically to smartphones and tablets: multi-currency net worth tracking, end-of-month cashflow forecasts, smart budget alerts, keyword rules & #tags, 100% local CSV/Excel import, balance reconcile, and A4 PDF reports. All records stay on your device—100% offline, zero servers, and zero AI.'
      : 'MyFinance Pro si adatta automaticamente a smartphone e tablet: patrimonio netto multi-valuta, previsione di fine mese, allarmi budget, regole automatiche con #tag, importazione locale CSV/Excel, ricalcolo saldo e report PDF A4. Tutti i dati restano sul tuo dispositivo: 100% offline, zero server e zero AI.';
  const welcomeLines = doc.splitTextToSize(welcomeText, contentWidth - 10);
  const welcomeBoxH = welcomeLines.length * 4.1 + 10;
  doc.roundedRect(margin, cursorY, contentWidth, welcomeBoxH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(79, 70, 229);
  doc.text(
    isDe ? 'WARUM MYFINANCE PRO?' : isEn ? 'WHY MYFINANCE PRO?' : 'COSA OFFRE MYFINANCE PRO',
    margin + 5,
    cursorY + 5.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(welcomeLines, margin + 5, cursorY + 10.5);
  cursorY += welcomeBoxH + 6;

  // Section 1: First Launch & Security
  drawSectionHeader(
    isDe
      ? '1. Erster Start, Registrierung & Datenschutz'
      : isEn
        ? '1. First Launch, Registration & Privacy'
        : '1. Primo Avvio, Registrazione & Sicurezza Locale'
  );
  drawParagraph(
    isDe
      ? '- Schnelle Ersteinrichtung: Beim ersten Öffnen wählen Sie Ihre bevorzugte Sprache (Italiano, Deutsch, English) und hinterlegen Namen, E-Mail-Adresse (für monatliche PDF-Auszüge) sowie Ihr lokales Passwort. Vorhandene Backups importieren Sie unter Optionen -> Datenwiederherstellung.'
      : isEn
        ? '- Guided onboarding: On first launch, select your preferred language (Italiano, Deutsch, English) and enter your name, email address (for monthly PDF statements), and local password. Previous backups can be restored anytime inside Options -> Data Restore.'
        : '- Schermata iniziale dedicata: al primo avvio scegli la lingua preferita (Italiano, Deutsch, English) e inserisci nome, cognome, email (per gli estratti conto PDF) e password locale. I backup .JSON si ripristinano dentro Opzioni -> Ripristino Dati.'
  );
  drawParagraph(
    isDe
      ? '- Passwort-/PIN-Sperre & Isolierter Android-Speicher: Aktivieren Sie Passwort-/PIN-Schutz inklusive lokalem OTP-Reset (100% offline). In der nativen Play-Store-App liegen Ihre Daten isoliert in IndexedDB, LocalStorage und Directory.Data – unabhängig vom Chrome-Verlauf.'
      : isEn
        ? '- Password/PIN Lock & Isolated Android Storage: Enable Password/PIN security with offline 6-digit OTP reset. In the native Play Store app, your financial data stays isolated inside IndexedDB, LocalStorage, and Directory.Data—safe even if you clear Chrome history.'
        : '- Sicurezza Password/PIN & Memoria Android Isolata: proteggi l\'app con Password/PIN e recupero OTP locale offline. Nell\'app Android nativa (Play Store) i dati restano in IndexedDB, LocalStorage e Directory.Data, completamente separati da Chrome.'
  );
  cursorY += 2;

  // Section 2: The 5 Main Tabs (2-column cards)
  drawSectionHeader(
    isDe
      ? '2. Aufbau der App: Die 5 Bereiche im Überblick'
      : isEn
        ? '2. App Navigation: The 5 Core Tabs'
        : '2. Struttura dell\'App: Le 5 Schede Principali'
  );

  const tabCards = isDe
    ? [
        {
          title: 'Home (Dashboard)',
          desc: 'Adaptives Smartphone-/Tablet-Layout, Gesamtvermögen in Basiswährung, Konten-Karussell, Schnellaktionen (Neu, Umbuchung, CSV, Abgleich), Favoriten, Prognose, Warnungen und Fälligkeiten.',
        },
        {
          title: 'Buchungen & Filter',
          desc: 'Sofortsuche und Filter nach Zeitraum, Typ, Konto, Kategorie und #Tag. Auf Tablets als 2-Spalten-Raster, Bearbeiten, Duplizieren und gefilterter PDF-Auszug.',
        },
        {
          title: 'Budgets, Sparziele & Schulden',
          desc: 'Monatliche Ausgabenlimits mit Ampel-Warnungen und Tagesbudget, Sparziele sowie Raten/Schulden im responsiven 2-Spalten-Layout auf Tablets.',
        },
        {
          title: 'Analysen & Diagramme',
          desc: 'Vermögensverlauf, Ausgabenverteilung nach Kategorie, Monatsvergleich (MoM) und #Tag-Auswertung nebeneinander auf größeren Bildschirmen.',
        },
        {
          title: 'Optionen, Zoom-Menü & Backup',
          desc: 'Schnellmenü oben mit Live-Zoom (70%-150%), Konten, Regeln, Kurse, Passwort/PIN & lokalem OTP, täglichem Auto-Backup mit Zielwahl und PDF-Export.',
        },
      ]
    : isEn
      ? [
          {
            title: 'Home Dashboard',
            desc: 'Adaptive smartphone & tablet layout, unified net worth in base currency, accounts carousel, 1-tap actions (New, Transfer, CSV, Reconcile), Forecast, Alerts, and Upcoming Bills.',
          },
          {
            title: 'Transactions',
            desc: 'Instant search and multi-filters by period, type, account, category, and #tag. Expands to 2-column grid on tablets, with 1-tap duplicate and filtered PDF statements.',
          },
          {
            title: 'Budgets, Goals & Debts',
            desc: 'Monthly category budgets with status alerts and daily allowance, savings jars, plus Debts & Installments arranged cleanly across phone and tablet widths.',
          },
          {
            title: 'Analytics',
            desc: 'Interactive balance history trend, category expense breakdown, Month-over-Month diff, and #Tag summary displayed side-by-side on tablets in your base currency.',
          },
          {
            title: 'Options, Quick Menu & Backup',
            desc: 'Top Quick Menu with 70%-150% display zoom, accounts, keyword rules, FX rates, Password/PIN & local OTP, daily auto-backup target, and PDF guides.',
          },
        ]
      : [
          {
            title: 'Home (Cruscotto)',
            desc: 'Layout adattivo smartphone/tablet, patrimonio unificato in valuta base, carosello conti, azioni rapide (Nuova, Giroconto, CSV, Ricalcolo), Previsione, Allarmi e Scadenze.',
          },
          {
            title: 'Movimenti',
            desc: 'Ricerca istantanea e filtri per periodo, tipo, conto, categoria e #tag. Griglia a 2 colonne su tablet, duplica movimento ad oggi e stampa/PDF filtrato.',
          },
          {
            title: 'Budget, Obiettivi & Debiti',
            desc: 'Limiti mensili per categoria con allarmi e margine giornaliero, salvadanai obiettivi e Debiti, Rate & Crediti con affiancamento automatico su tablet.',
          },
          {
            title: 'Analisi & Grafici',
            desc: 'Andamento storico patrimonio, ripartizione spese, confronto Mese vs Mese e riepilogo #tag affiancati su schermi ampi nella tua valuta base.',
          },
          {
            title: 'Opzioni, Zoom & Backup',
            desc: 'Menu Rapido in alto con zoom 70%-150%, conti, regole, cambi, Password/PIN & OTP locale, auto-backup giornaliero con destinazione scelta e guide PDF.',
          },
        ];

  const colW = (contentWidth - 4) / 2;
  for (let i = 0; i < tabCards.length; i += 2) {
    const rowItems = [tabCards[i], tabCards[i + 1]].filter(Boolean);
    const linesList = rowItems.map((item) => doc.splitTextToSize(item.desc, colW - 8));
    const maxLines = Math.max(...linesList.map((l) => l.length));
    const cardH = Math.max(24, maxLines * 3.7 + 11);

    rowItems.forEach((item, colIdx) => {
      const x = margin + colIdx * (colW + 4);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, cursorY, colW, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(79, 70, 229);
      doc.text(item.title, x + 4, cursorY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(linesList[colIdx], x + 4, cursorY + 10.5);
    });

    cursorY += cardH + 3.5;
  }

  drawFooter(1, 2);

  // ==================== PAGE 2 ====================
  doc.addPage();
  cursorY = margin;

  // Mini White Header on Page 2
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, 14, 2, 2, 'FD');
  doc.setFillColor(79, 70, 229);
  doc.rect(margin, cursorY, 2.5, 14, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.5);
  doc.line(margin, cursorY + 14, pageWidth - margin, cursorY + 14);
  doc.setLineWidth(0.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isDe
      ? 'MYFINANCE PRO - ERWEITERTE FUNKTIONEN & PRAXISTIPPS'
      : isEn
        ? 'MYFINANCE PRO - ADVANCED FEATURES & DAILY WORKFLOW'
        : 'MYFINANCE PRO - FUNZIONI AVANZATE & USO QUOTIDIANO',
    margin + 6.5,
    cursorY + 9
  );
  cursorY += 20;

  // Section 3: Multi-Currency & Forecast
  drawSectionHeader(
    isDe
      ? '3. Multi-Währungs-Vermögen & Monatsend-Prognose'
      : isEn
        ? '3. Multi-Currency Net Worth & Cashflow Forecast'
        : '3. Patrimonio Multi-Valuta & Previsione di Fine Mese'
  );
  drawParagraph(
    isDe
      ? '- 5 Währungen (EUR, USD, GBP, JPY, CHF): Jedes Konto behält seinen echten Originalsaldo. Im Home-Banner und in den Analysen werden alle Beträge anhand aktueller Live-Kurse (EZB / Frankfurter & ExchangeRate-API) oder offline gespeicherter Kurse in Ihre gewählte Basiswährung umgerechnet.'
      : isEn
        ? '- 5 Currencies (EUR, USD, GBP, JPY, CHF): Each account keeps its exact native balance, while Home Net Worth, Budgets, and Analytics automatically convert totals into your selected base currency using live rates (ECB / Frankfurter & ExchangeRate-API) or saved offline rates.'
        : '- 5 Valute Supportate (EUR, USD, GBP, JPY, CHF): ogni conto mantiene il saldo reale nella propria valuta nativa; Patrimonio Netto, Budget e Analisi convertono automaticamente tutto nella tua Valuta Base con tassi live (BCE / Frankfurter & ExchangeRate-API) o manuali offline.'
  );
  drawParagraph(
    isDe
      ? '- Monatsend-Prognose & Budget-Warnungen: Die App kombiniert bereits gebuchte Umsätze, noch ausstehende Dauerbuchungen bis Monatsende und Ihr tägliches Ausgabentempo, um den voraussichtlichen Kontostand am Monatsende sowie Risiko-Kategorien frühzeitig anzuzeigen.'
      : isEn
        ? '- Cashflow Forecast & Budget Alerts: The forecast card combines month-to-date activity, remaining scheduled recurring items, and your variable daily spending pace to project your end-of-month balance and flag categories at pacing risk.'
        : '- Previsione Fine Mese & Allarmi Budget: la scheda previsionale unisce entrate/uscite reali del mese, scadenze ricorrenti attese e ritmo medio giornaliero delle spese variabili per stimare il saldo finale del mese e segnalare in anticipo eventuali budget a rischio.'
  );
  cursorY += 2;

  // Section 4: Rules, Tags & CSV/Excel Import
  drawSectionHeader(
    isDe
      ? '4. Automatische Regeln, #Tags & Kontoauszug-Import'
      : isEn
        ? '4. Auto-Categorization Rules, #Tags & Statement Import'
        : '4. Regole Automatiche, #Tag & Importazione Bancaria'
  );
  drawParagraph(
    isDe
      ? '- Schlüsselwort-Regeln: Legen Sie unter Einstellungen -> Regeln Regeln wie "rewe, lidl -> Lebensmittel + #supermarkt" an. Sie greifen live bei neuen Buchungen, beim CSV-Import sowie rückwirkend auf Knopfdruck für den gesamten Verlauf.'
      : isEn
        ? '- Keyword Rules: Define rules under Settings -> Auto Rules (e.g. "lidl, coop -> Groceries + #supermarket"). Rules trigger live while typing, during CSV import, or retroactively across existing history.'
        : '- Regole per Parole Chiave: in Impostazioni -> Regole Automatiche imposti parole chiave (es. "esselunga, coop -> Alimentari + #supermercato") che assegnano automaticamente categoria e #tag ai nuovi movimenti, alle importazioni CSV o allo storico con un clic.'
  );
  drawParagraph(
    isDe
      ? '- 100% lokaler CSV-/Excel-Import & Saldenabgleich: Bankauszüge (.csv, .xlsx) werden direkt im Arbeitsspeicher Ihres Geräts geparst (kein Server-Upload), inkl. Duplikat-Prüfung und Saldenabgleich.'
      : isEn
        ? '- 100% Local CSV/Excel Import & Balance Reconcile: Bank statements (.csv, .xlsx) are parsed strictly in device memory (zero server uploads), with duplicate checks and instant balance reconciliation.'
        : '- Importazione Locale CSV/Excel & Ricalcolo Saldo: gli estratti conto (.csv, .xlsx) vengono elaborati solo in memoria locale (zero invii a server), con filtro anti-duplicati e ricalcolo saldo.'
  );
  cursorY += 2;

  // Section 5: Recurring & Monthly PDF Email
  drawSectionHeader(
    isDe
      ? '5. Dauerbuchungen & Monatlicher PDF-Kontoauszug'
      : isEn
        ? '5. Recurring Schedules & Monthly Email PDF'
        : '5. Scadenzario Ricorrenti & Estratto Conto Email'
  );
  drawParagraph(
    isDe
      ? '- Dauerbuchungen & Monatsauszug: Planen Sie Miete, Gehalt oder Abos (manuell oder vollautomatisch bei Fälligkeit) und erstellen oder versenden Sie den monatlichen PDF-Kontoauszug direkt an Ihre registrierte E-Mail.'
      : isEn
        ? '- Recurring Bills & Monthly Statement: Automate salaries, rent, and subscriptions on schedule, and generate or send your A4 monthly PDF statement directly to your registered email.'
        : '- Movimenti Ricorrenti & Estratto Conto PDF: gestisci stipendi, affitti e abbonamenti nello Scadenzario e genera o invia via email il riepilogo mensile PDF A4.'
  );
  cursorY += 2;

  // Section 6: Native Android App, Backups & Password/PIN Lock
  drawSectionHeader(
    isDe
      ? '6. Native Android-App, Backup & Passwort-/PIN-Schutz'
      : isEn
        ? '6. Native Android App, Backups & Password/PIN Security'
        : '6. App Android Nativa, Backup & Sicurezza Password/PIN'
  );
  drawParagraph(
    isDe
      ? '- Isolierter Speicher, App-Ordner & Nativer Druck: Die Play-Store-App (Android 16) trennt Daten von Chrome und ordnet Exporte automatisch unter Documents/MyFinance_Pro/. Nutzen Sie Passwort/PIN + Offline-OTP, nativen A4-Druck bzw. Druckvorschau und volle DSGVO-Transparenz (keine KI, kein Tracking).'
      : isEn
        ? '- Isolated Storage, App Folders & Native Print: The Play Store app (Android 16) isolates data from Chrome and organizes exports under Documents/MyFinance_Pro/. Use Password/PIN + offline OTP, native A4 printing/preview, and full GDPR transparency (zero AI, zero tracking).'
        : '- Memoria Isolata, Cartelle Dedicate & Stampa Nativa: l\'app Play Store (Android 16) separa i dati da Chrome e organizza i file in Documents/MyFinance_Pro/. Usa Password/PIN + OTP offline, stampa A4 nativa/anteprima e informativa GDPR aggiornata (zero AI, zero tracciamento).'
  );
  cursorY += 3;

  // Quick Checklist Box
  const checklistItems = isDe
    ? [
        '1. Konto-Währungen und Basiswährung unter Einstellungen -> Wechselkurse festlegen.',
        '2. Schriftgröße/Zoom (70%-150%) bequem im Schnellmenü (3 Punkte) für Handy oder Tablet anpassen.',
        '3. Wiederkehrende Fixkosten und 2-3 Monatsbudgets mit #Tag-Regeln hinterlegen.',
        '4. Tägliches Auto-Backup (Zielordner) und monatlichen PDF-Kontoauszug aktivieren.',
      ]
    : isEn
      ? [
          '1. Set your account currencies and preferred Base Currency in Settings.',
          '2. Adjust interface zoom (70%-150%) from the top Quick Menu (3 dots) for phone or tablet.',
          '3. Add recurring bills & 2-3 monthly budgets with keyword #tag rules.',
          '4. Enable Daily Auto-Backup (target folder) and Monthly PDF Email Statements.',
        ]
      : [
          '1. Verifica le valute dei conti e scegli la Valuta Base nelle Impostazioni.',
          '2. Regola lo zoom (70%-150%) dal Menu Rapido (3 puntini) per adattare la vista a smartphone o tablet.',
          '3. Inserisci ricorrenze fisse e 2-3 budget mensili con regole automatiche #tag.',
          '4. Attiva il Backup Automatico giornaliero (con cartella scelta) e l\'Estratto Conto PDF.',
        ];

  const boxH = checklistItems.length * 5.2 + 12;
  doc.setFillColor(240, 253, 244); // Emerald 50
  doc.setDrawColor(167, 243, 208); // Emerald 200
  doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  doc.text(
    isDe
      ? '4 SCHRITTE FÜR DEN OPTIMALEN START'
      : isEn
        ? '4 QUICK STEPS TO GET STARTED'
        : '4 PASSI CONSIGLIATI PER INIZIARE SUBITO',
    margin + 5,
    cursorY + 6
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(30, 41, 59);
  let checkY = cursorY + 12;
  checklistItems.forEach((line) => {
    doc.text(line, margin + 5, checkY);
    checkY += 5.2;
  });

  drawFooter(2, 2);

  const fileName = isDe
    ? 'MyFinance_Pro_Einfuehrung.pdf'
    : isEn
      ? 'MyFinance_Pro_Introduction.pdf'
      : 'MyFinance_Pro_Introduzione.pdf';

  return { doc, fileName };
}

export function generateAppIntroPdf(language: Language = 'it'): string {
  const { doc, fileName } = buildAppIntroPdfDocument(language);
  savePdfDocument(doc, fileName, { folder: 'documents' });
  return fileName;
}

export {
  buildCompleteGuidePdfDocument,
  generateCompleteGuidePdf,
  buildTrilingualCompleteGuidePdfDocument,
  generateTrilingualCompleteGuidePdf,
} from './completeGuidePdf';



