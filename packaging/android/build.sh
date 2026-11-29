#!/usr/bin/env bash
# Gera o APK do GCP-Mail (release, ARM) já alinhado e assinado em ./GCP-Mail.apk.
# Usado pelos workflows de CI e de Release. Requer ANDROID_SDK_ROOT e NDK_HOME.
set -euo pipefail
cd "$(dirname "$0")/../.."
npx tauri android init --ci
bash packaging/android/prepare.sh
# Build de release (sem símbolos de depuração) só para celulares ARM: APK de poucas dezenas de MB.
npx tauri android build --apk --ci --target aarch64 armv7
apk=$(find src-tauri/gen/android -name '*release-unsigned.apk' | head -1)
[ -n "$apk" ] || apk=$(find src-tauri/gen/android -name '*release*.apk' | head -1)
tools="$ANDROID_SDK_ROOT/build-tools/34.0.0"
"$tools/zipalign" -f -p 4 "$apk" aligned.apk
if [ -n "${ANDROID_KEYSTORE_B64:-}" ]; then
  echo "$ANDROID_KEYSTORE_B64" | base64 -d > release.jks
  "$tools/apksigner" sign --ks release.jks --ks-pass env:ANDROID_KEY_PASSWORD --out GCP-Mail.apk aligned.apk
else
  # Sem chave configurada nos secrets: assina com uma chave gerada na hora (instala normalmente;
  # para atualizar por cima no celular, configure ANDROID_KEYSTORE_B64 e ANDROID_KEY_PASSWORD).
  keytool -genkeypair -keystore temp.jks -storepass gcpmail -keypass gcpmail -alias gcp -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=GCP-Mail, O=Gestao Cultural Pro, C=BR"
  "$tools/apksigner" sign --ks temp.jks --ks-pass pass:gcpmail --out GCP-Mail.apk aligned.apk
fi
ls -la GCP-Mail.apk
