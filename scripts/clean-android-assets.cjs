const fs = require('fs');
const path = require('path');

function removeTarget(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    fs.rmSync(targetPath, { recursive: true, force: true });
    return 1;
  }
  fs.unlinkSync(targetPath);
  return 1;
}

function cleanAndroidAssets() {
  const androidPublicDir = path.resolve('android/app/src/main/assets/public');
  if (!fs.existsSync(androidPublicDir)) {
    console.log('[android-clean] android public assets directory not found, skipping.');
    return;
  }

  const removableRelativePaths = [
    'assets/aistudio',
    'screenshots',
    'google-play-banner-1024x500.png',
    'myfinance_standalone.html',
    'myfinance_complete.html',
    'standalone.html',
    'myfinance_app.html',
    'myfinance_app.zip',
    'myfinance_standalone.zip',
    'MyFinance_Pro_Complete_Guide_EN.pdf',
    'MyFinance_Pro_Guida_Completa_IT.pdf',
    'MyFinance_Pro_Guida_Completa_IT_DE_EN.pdf',
    'MyFinance_Pro_Introduzione.pdf',
    'MyFinance_Pro_Vollstaendige_Anleitung_DE.pdf',
  ];

  let removedCount = 0;
  for (const rel of removableRelativePaths) {
    removedCount += removeTarget(path.join(androidPublicDir, rel));
  }

  console.log(`[android-clean] Removed ${removedCount} non-APK redundant assets from android assets/public.`);
}

cleanAndroidAssets();
