# Guida Compilazione App Android Nativa (.AAB Play Store & .APK) - MyFinance Pro

**Package ID Play Store:** `com.pontedoro.myfinancepro`  
**Architettura:** WebView Nativa Offline (**Capacitor** + **Android Studio**)  
**Costo Server:** `0 €` (100% locale sul telefono dell'utente)

---

## Perché WebView Nativa Capacitor invece di TWA / Chrome?

Con la versione **Capacitor nativa (`.aab`)**:
- L'app gira nella propria **WebView privata Android** (`/data/user/0/com.pontedoro.myfinancepro/`), **completamente separata da Google Chrome**.
- Se un utente cancella **tutta la cronologia, i cookie o i dati dei siti in Chrome**, i dati finanziari salvati dentro **MyFinance Pro** **NON vengono cancellati**.
- In più l'app salva automaticamente una copia specchio dei dati nella memoria interna Android (`Directory.Data`) e consente di esportare backup `.json`/`.csv` e notifiche locali native tramite `@capacitor/local-notifications`.

---

## Come generare il file `.aab` firmato per Google Play Store

Il progetto contiene già la cartella `/android/` configurata con l'ID `com.pontedoro.myfinancepro`.

### 1. Sul tuo PC / Mac
1. Clicca **"Salva su GitHub"** in Google AI Studio (oppure scarica il progetto ZIP) e fai `git pull` sul tuo computer.
2. Apri il terminale nella cartella del progetto ed esegui:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
   *(Questo compila `dist/`, aggiorna gli asset web in `android/app/src/main/assets/public/` e apre Android Studio).*

### 2. Aggiornare `versionCode` prima di ogni rilascio su Play Console
Apri il file `android/app/build.gradle` e assicurati che `versionCode` sia **più alto** rispetto all'ultima versione già pubblicata su Google Play Console (ad es. se sul Play Store hai `versionCode 1`, imposta `versionCode 2`, `versionName "2.0.0"`).

### 3. Generare il Bundle `.aab` firmato
1. In **Android Studio**, attendi che il Gradle Sync termini senza errori.
2. Nel menu in alto seleziona:
   **Build > Generate Signed Bundle / APK...**
3. Scegli **Android App Bundle** e premi **Next**.
4. Seleziona il **tuo stesso keystore `.jks` di upload** usato su Google Play Console per `com.pontedoro.myfinancepro` (inserendo alias e password).
   > **Importante:** Per aggiornare un'app già presente sul Play Store, è obbligatorio usare la stessa chiave di firma (o richiedere reset della chiave upload su Play Console se smarrita).
5. Seleziona la build variant **release** e premi **Create**.
6. Al termine troverai il pacchetto pronto per Play Console in:
   `android/app/build/outputs/bundle/release/app-release.aab`

### 4. Test rapido `.apk` su telefono (opzionale)
Per generare un APK di test da installare via USB:
- In Android Studio: **Build > Build Bundle(s) / APK(s) > Build APK(s)**
- File generato: `android/app/build/outputs/apk/debug/app-debug.apk`
