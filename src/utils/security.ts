/**
 * Security, User Registration & App Lock Utilities (Password & Email OTP Recovery)
 * Fully offline, standalone and privacy-preserving.
 */
import { saveToIndexedDB } from './deviceStorage';

export interface SecuritySettings {
  enabled: boolean;
  firstName?: string;
  lastName?: string;
  email?: string;
  passwordHash: string; // SHA-256 hex string
  salt: string;
  passwordHint?: string;
  recoveryEmail?: string; // Synced with registered email
  recoveryCodeHash?: string; // OTP hash for resetting password
  recoveryCodeExpires?: number; // Expiry timestamp of OTP
  autoLockMinutes: number; // 0 = immediate, 1 = 1 min, 5 = 5 min, etc.
  lastUnlockedTimestamp?: number;
  registeredAt?: string;
}

const SECURITY_STORAGE_KEY = 'myfinance_security_settings_v1';

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  enabled: false,
  firstName: '',
  lastName: '',
  email: '',
  passwordHash: '',
  salt: '',
  passwordHint: '',
  recoveryEmail: '',
  autoLockMinutes: 0,
};

/**
 * Generate a random salt hex string
 */
export function generateSalt(length: number = 16): string {
  const arr = new Uint8Array(length);
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash a password using SHA-256 with a salt
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const combined = password + '::' + salt + '::myfinance_secret_salt_2026';
  const enc = new TextEncoder();
  const data = enc.encode(combined);

  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    try {
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (e) {
      console.warn('SubtleCrypto digest fallback:', e);
    }
  }

  // Pure JS fallback hash (FNV-1a 64-bit variant) if crypto.subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < combined.length; i++) {
    const code = combined.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ (code + i), 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Retrieve saved security & user registration settings
 */
export function getSecuritySettings(): SecuritySettings {
  try {
    const raw = localStorage.getItem(SECURITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const merged: SecuritySettings = { ...DEFAULT_SECURITY_SETTINGS, ...parsed };
      if (!merged.email && merged.recoveryEmail) {
        merged.email = merged.recoveryEmail;
      }
      if (!merged.recoveryEmail && merged.email) {
        merged.recoveryEmail = merged.email;
      }
      return merged;
    }
  } catch (e) {
    console.error('Error reading security settings:', e);
  }
  return { ...DEFAULT_SECURITY_SETTINGS };
}

/**
 * Save security settings
 */
export function saveSecuritySettings(settings: SecuritySettings): void {
  try {
    const clean: SecuritySettings = {
      enabled: settings.enabled,
      firstName: settings.firstName || '',
      lastName: settings.lastName || '',
      email: (settings.email || settings.recoveryEmail || '').trim().toLowerCase(),
      passwordHash: settings.passwordHash,
      salt: settings.salt,
      passwordHint: settings.passwordHint || '',
      recoveryEmail: (settings.recoveryEmail || settings.email || '').trim().toLowerCase(),
      recoveryCodeHash: settings.recoveryCodeHash,
      recoveryCodeExpires: settings.recoveryCodeExpires,
      autoLockMinutes: settings.autoLockMinutes ?? 0,
      lastUnlockedTimestamp: settings.lastUnlockedTimestamp,
      registeredAt: settings.registeredAt,
    };
    localStorage.setItem(SECURITY_STORAGE_KEY, JSON.stringify(clean));
    saveToIndexedDB('securitySettings', clean);
  } catch (e) {
    console.error('Error saving security settings:', e);
  }
}

/**
 * Check if a full user account (Nome, Cognome, Email, Password) has been registered
 */
export function isUserRegistered(settings?: SecuritySettings): boolean {
  const s = settings || getSecuritySettings();
  return Boolean(
    s.firstName?.trim() &&
      s.lastName?.trim() &&
      (s.email?.trim() || s.recoveryEmail?.trim()) &&
      s.passwordHash
  );
}

/**
 * Register a user with First Name, Last Name, Email and Password
 */
export async function registerUserAccount(params: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  passwordHint?: string;
  autoLockMinutes?: number;
  language?: 'it' | 'de' | 'en';
}): Promise<{ success: boolean; settings?: SecuritySettings; error?: string }> {
  const lang = params.language || 'it';
  const firstName = params.firstName.trim();
  const lastName = params.lastName.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password.trim();

  if (firstName.length < 2) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie Ihren Vornamen ein (mind. 2 Zeichen).'
          : lang === 'en'
            ? 'Please enter your First Name (at least 2 characters).'
            : 'Inserisci il tuo Nome (almeno 2 caratteri).',
    };
  }
  if (lastName.length < 2) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie Ihren Nachnamen ein (mind. 2 Zeichen).'
          : lang === 'en'
            ? 'Please enter your Last Name (at least 2 characters).'
            : 'Inserisci il tuo Cognome (almeno 2 caratteri).',
    };
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
          : lang === 'en'
            ? 'Please enter a valid Email address.'
            : 'Inserisci un indirizzo Email valido.',
    };
  }
  if (password.length < 4) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Das Passwort muss mindestens 4 Zeichen oder Ziffern enthalten.'
          : lang === 'en'
            ? 'Password must contain at least 4 characters or digits.'
            : 'La Password deve contenere almeno 4 caratteri o cifre.',
    };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const current = getSecuritySettings();

  const updated: SecuritySettings = {
    ...current,
    enabled: true,
    firstName,
    lastName,
    email,
    recoveryEmail: email,
    passwordHash,
    salt,
    passwordHint: (params.passwordHint || '').trim(),
    autoLockMinutes: params.autoLockMinutes ?? current.autoLockMinutes ?? 0,
    lastUnlockedTimestamp: Date.now(),
    registeredAt: current.registeredAt || new Date().toISOString(),
    recoveryCodeHash: undefined,
    recoveryCodeExpires: undefined,
  };

  saveSecuritySettings(updated);
  return { success: true, settings: updated };
}

/**
 * Update existing registered user profile details (Nome, Cognome, Email)
 */
export function updateUserProfile(
  params: { firstName: string; lastName: string; email: string; language?: 'it' | 'de' | 'en' },
  settings?: SecuritySettings
): { success: boolean; settings?: SecuritySettings; error?: string } {
  const lang = params.language || 'it';
  const firstName = params.firstName.trim();
  const lastName = params.lastName.trim();
  const email = params.email.trim().toLowerCase();

  if (firstName.length < 2) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie Ihren Vornamen ein (mind. 2 Zeichen).'
          : lang === 'en'
            ? 'Please enter your First Name (at least 2 characters).'
            : 'Inserisci il tuo Nome (almeno 2 caratteri).',
    };
  }
  if (lastName.length < 2) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie Ihren Nachnamen ein (mind. 2 Zeichen).'
          : lang === 'en'
            ? 'Please enter your Last Name (at least 2 characters).'
            : 'Inserisci il tuo Cognome (almeno 2 caratteri).',
    };
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      error:
        lang === 'de'
          ? 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
          : lang === 'en'
            ? 'Please enter a valid Email address.'
            : 'Inserisci un indirizzo Email valido.',
    };
  }

  const stored = getSecuritySettings();
  const current: SecuritySettings = { ...DEFAULT_SECURITY_SETTINGS, ...settings, ...stored };
  const updated: SecuritySettings = {
    ...current,
    firstName,
    lastName,
    email,
    recoveryEmail: email,
    registeredAt: current.registeredAt || new Date().toISOString(),
  };

  saveSecuritySettings(updated);
  return { success: true, settings: updated };
}

/**
 * Verify an entered password against stored security settings
 */
export async function verifyPassword(password: string, settings?: SecuritySettings): Promise<boolean> {
  const stored = getSecuritySettings();
  const current: SecuritySettings = { ...DEFAULT_SECURITY_SETTINGS, ...settings, ...stored };
  if (!current.enabled || !current.passwordHash || !current.salt) {
    return true; // No password required
  }
  const computedHash = await hashPassword(password, current.salt);
  return computedHash === current.passwordHash;
}

/**
 * Generate a 6-digit numeric recovery verification code
 */
export function generateRecoveryCode(): string {
  const digits = '0123456789';
  let code = '';
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const arr = new Uint8Array(6);
    window.crypto.getRandomValues(arr);
    for (let i = 0; i < 6; i++) {
      code += digits[arr[i] % 10];
    }
    return code;
  }
  for (let i = 0; i < 6; i++) {
    code += digits[Math.floor(Math.random() * digits.length)];
  }
  return code;
}

/**
 * Prepare password recovery: generates OTP, stores hash & expiry (15 mins), and prepares email draft
 */
export async function requestPasswordRecovery(
  email: string,
  settings?: SecuritySettings
): Promise<{
  success: boolean;
  code?: string;
  mailtoUrl?: string;
  updatedSettings?: SecuritySettings;
  error?: string;
}> {
  const stored = getSecuritySettings();
  const current: SecuritySettings = { ...DEFAULT_SECURITY_SETTINGS, ...settings, ...stored };
  const normalizedEmail = email.trim().toLowerCase();
  const savedEmail = (current.recoveryEmail || current.email || '').trim().toLowerCase();

  // If a recovery/account email was previously set, verify it matches
  if (savedEmail && savedEmail.length > 3 && savedEmail !== normalizedEmail) {
    return {
      success: false,
      error: `L'email inserita non corrisponde all'email registrata (${savedEmail.replace(/(.{2})(.*)(@.*)/, '$1***$3')}).`,
    };
  }

  const code = generateRecoveryCode();
  const salt = generateSalt(8);
  const codeHash = await hashPassword(code, salt);
  const expires = Date.now() + 15 * 60 * 1000; // 15 minutes validity

  // Save active OTP in sessionStorage as well as salted hash in localStorage
  try {
    sessionStorage.setItem('myfinance_active_recovery_otp', code);
    sessionStorage.setItem('myfinance_active_recovery_expires', String(expires));
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  const updatedSettings: SecuritySettings = {
    ...current,
    email: current.email || normalizedEmail,
    recoveryEmail: savedEmail || normalizedEmail,
    recoveryCodeHash: `${salt}:${codeHash}`,
    recoveryCodeExpires: expires,
  };
  saveSecuritySettings(updatedSettings);

  const fullName = [current.firstName, current.lastName].filter(Boolean).join(' ') || 'utente';

  // Subject and body for recovery email
  const subject = encodeURIComponent('MyFinance Pro - Codice di Recupero Password');
  const body = encodeURIComponent(
    `Gentile ${fullName},\n\nEcco il tuo codice di sicurezza (OTP) per reimpostare la password di accesso a MyFinance Pro:\n\n` +
      `  CODICE DI RECUPERO: ${code}\n\n` +
      `Questo codice scade tra 15 minuti.\n\n` +
      `Inserisci questo codice a 6 cifre nella schermata di recupero dell'applicazione per sbloccare i tuoi dati e salvare una nuova password.\n\n` +
      `Cordiali saluti,\nMyFinance Pro`
  );
  const mailtoUrl = `mailto:${encodeURIComponent(normalizedEmail)}?subject=${subject}&body=${body}`;

  return {
    success: true,
    code,
    mailtoUrl,
    updatedSettings,
  };
}

/**
 * Reset password using the 6-digit recovery OTP code
 */
export async function resetPasswordWithRecoveryCode(
  recoveryCode: string,
  newPassword: string,
  settings?: SecuritySettings
): Promise<{ success: boolean; error?: string; updatedSettings?: SecuritySettings }> {
  const stored = getSecuritySettings();
  const current: SecuritySettings = { ...DEFAULT_SECURITY_SETTINGS, ...settings, ...stored };
  const cleanCode = recoveryCode.trim().replace(/\D/g, '');

  if (!cleanCode || cleanCode.length !== 6) {
    return { success: false, error: 'Inserisci il codice di sicurezza completo a 6 cifre.' };
  }

  let codeMatches = false;

  // 1. Check against active session OTP if available
  try {
    const sessionOtp = sessionStorage.getItem('myfinance_active_recovery_otp');
    const sessionExpires = Number(sessionStorage.getItem('myfinance_active_recovery_expires') || '0');
    if (sessionOtp && cleanCode === sessionOtp) {
      if (sessionExpires && Date.now() > sessionExpires) {
        return { success: false, error: 'Il codice di recupero è scaduto (validità 15 minuti). Richiedine uno nuovo.' };
      }
      codeMatches = true;
    }
  } catch {
    // Ignore sessionStorage read errors
  }

  // 2. Check against hashed OTP in localStorage security settings
  if (!codeMatches && current.recoveryCodeHash && current.recoveryCodeExpires) {
    if (Date.now() > current.recoveryCodeExpires) {
      return { success: false, error: 'Il codice di recupero è scaduto (validità 15 minuti). Richiedine uno nuovo.' };
    }
    const parts = current.recoveryCodeHash.split(':');
    if (parts.length === 2) {
      const [salt, expectedHash] = parts;
      const inputHash = await hashPassword(cleanCode, salt);
      if (inputHash === expectedHash) {
        codeMatches = true;
      }
    }
  }

  if (!codeMatches) {
    return { success: false, error: 'Codice OTP non corretto o scaduto. Verifica le 6 cifre generate e riprova.' };
  }

  if (!newPassword || newPassword.trim().length < 4) {
    return { success: false, error: 'La nuova password deve contenere almeno 4 caratteri o cifre.' };
  }

  // Clear session OTP after use
  try {
    sessionStorage.removeItem('myfinance_active_recovery_otp');
    sessionStorage.removeItem('myfinance_active_recovery_expires');
  } catch {
    // Ignore sessionStorage errors
  }

  // Create new password hash
  const newSalt = generateSalt();
  const newHash = await hashPassword(newPassword.trim(), newSalt);

  const updated: SecuritySettings = {
    ...current,
    enabled: true,
    passwordHash: newHash,
    salt: newSalt,
    recoveryCodeHash: undefined,
    recoveryCodeExpires: undefined,
    lastUnlockedTimestamp: Date.now(),
  };

  saveSecuritySettings(updated);
  return { success: true, updatedSettings: updated };
}

/**
 * Helper to check if app should be locked based on elapsed time
 */
export function shouldAppBeLocked(settings: SecuritySettings): boolean {
  if (!settings.enabled || !settings.passwordHash) {
    return false;
  }
  if (settings.autoLockMinutes === 0) {
    return true;
  }
  if (!settings.lastUnlockedTimestamp) {
    return true;
  }
  const now = Date.now();
  const elapsedMinutes = (now - settings.lastUnlockedTimestamp) / (1000 * 60);
  return elapsedMinutes >= settings.autoLockMinutes;
}

