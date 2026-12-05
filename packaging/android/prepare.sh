#!/usr/bin/env bash
# Ajusta o projeto Android gerado por "tauri android init" (src-tauri/gen/android, que não fica no git):
#  1. ícones do GCP-Mail (em vez do ícone padrão do Tauri);
#  2. a interface não fica atrás da barra de status, do entalhe da câmera nem da barra de navegação
#  3. faixa no meio da borda direita reservada ao gesto "avançar" do app
#     (o Android 15 desenha o app de ponta a ponta; aqui reservamos esse espaço e o espaço do teclado).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
gen="$root/src-tauri/gen/android"
res="$gen/app/src/main/res"
[ -d "$res" ] || { echo "Projeto Android não encontrado em $gen (rode 'npx tauri android init' antes)"; exit 1; }

# 1. Ícones
rm -f "$res"/mipmap-*/ic_launcher*.png "$res"/mipmap-*/ic_launcher*.webp
cp -r "$root/src-tauri/icons/android/." "$res/"
# Notificações: ícone pequeno monocromático (envelope do GCP-Mail) e o logo colorido como ícone grande
mkdir -p "$res/drawable" "$res/drawable-nodpi"
cat > "$res/drawable/ic_stat_gcpmail.xml" <<'XML'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M4,6.5C4,5.67 4.67,5 5.5,5h10.2a4.6,4.6 0,0 0,-0.2 1.3c0,0.24 0.02,0.47 0.05,0.7L12,9.6 6.1,6.6A0.75,0.75 0,1 0,5.4 7.9l6.25,3.2a0.75,0.75 0,0 0,0.7 0l4.1,-2.1A4.5,4.5 0,0 0,20 10.8V17.5c0,0.83 -0.67,1.5 -1.5,1.5h-13C4.67,19 4,18.33 4,17.5z"/>
  <path android:fillColor="#FFFFFFFF" android:pathData="M20.1,6.3m-2.6,0a2.6,2.6 0,1 1,5.2 0a2.6,2.6 0,1 1,-5.2 0"/>
</vector>
XML
cp "$root/docs/branding/icon-256.png" "$res/drawable-nodpi/ic_large_gcpmail.png"

# 2. Margens das barras do sistema
main=$(find "$gen/app/src/main" -name MainActivity.kt | head -1)
[ -n "$main" ] || { echo "MainActivity.kt não encontrado"; exit 1; }
pkg=$(grep -m1 '^package ' "$main")
cat > "$main" <<KOTLIN
$pkg

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

// Ponte da interface com o Android para instalar a atualização baixada pelo próprio app.
// Só aceita arquivos .apk da pasta de cache do GCP-Mail.
class GcpAndroidBridge(private val act: Activity) {
  @JavascriptInterface
  fun installApk(path: String): String {
    return try {
      val f = java.io.File(path).canonicalFile
      val roots = listOfNotNull(act.cacheDir, act.externalCacheDir).map { it.canonicalPath }
      if (!f.exists() || !f.name.endsWith(".apk") || roots.none { f.path.startsWith(it + java.io.File.separator) }) return "invalid"
      // Android 8+: o usuário precisa permitir "instalar apps desconhecidos" para o GCP-Mail uma única vez
      if (android.os.Build.VERSION.SDK_INT >= 26 && !act.packageManager.canRequestPackageInstalls()) {
        act.runOnUiThread { act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.packageName))) }
        return "permission"
      }
      val uri = FileProvider.getUriForFile(act, act.packageName + ".gcpupdates", f)
      val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      act.runOnUiThread { act.startActivity(intent) }
      "ok"
    } catch (e: Exception) {
      "error: " + (e.message ?: e.toString())
    }
  }
}

class MainActivity : TauriActivity() {
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(GcpAndroidBridge(this), "GcpAndroid")
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // O conteúdo fica entre a barra de status/entalhe e a barra de navegação; o teclado empurra a tela.
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val content = findViewById<View>(android.R.id.content)
    val light = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) != android.content.res.Configuration.UI_MODE_NIGHT_YES
    content.setBackgroundColor(if (light) Color.parseColor("#F6F4FE") else Color.parseColor("#14121F"))
    WindowCompat.getInsetsController(window, content).apply {
      isAppearanceLightStatusBars = light
      isAppearanceLightNavigationBars = light
    }
    ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
      WindowInsetsCompat.CONSUMED
    }
    // Gesto "avançar" do app: reserva ao app uma faixa no meio da borda direita (o sistema usa as bordas para "voltar").
    content.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
      if (android.os.Build.VERSION.SDK_INT >= 29) {
        val d = resources.displayMetrics.density
        val band = (200 * d).toInt()
        val edge = (32 * d).toInt()
        val top = maxOf(0, (v.height - band) / 2)
        v.systemGestureExclusionRects = listOf(android.graphics.Rect(v.width - edge, top, v.width, top + band))
      }
    }
  }
}
KOTLIN
# 3. Atualização dentro do app: permissão para pedir a instalação e FileProvider para entregar o APK baixado
manifest="$gen/app/src/main/AndroidManifest.xml"
mkdir -p "$res/xml"
cat > "$res/xml/gcp_update_paths.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<paths>
  <cache-path name="gcp_cache" path="." />
  <external-cache-path name="gcp_ext_cache" path="." />
</paths>
XML
if ! grep -q "REQUEST_INSTALL_PACKAGES" "$manifest"; then
  sed -i 's#<application#<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application#' "$manifest"
fi
if ! grep -q "gcpupdates" "$manifest"; then
  sed -i 's#</application>#    <provider android:name="androidx.core.content.FileProvider" android:authorities="${applicationId}.gcpupdates" android:exported="false" android:grantUriPermissions="true">\n            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/gcp_update_paths" />\n        </provider>\n    </application>#' "$manifest"
fi
grep -q "REQUEST_INSTALL_PACKAGES" "$manifest" && grep -q "gcpupdates" "$manifest" || { echo "Falha ao ajustar o AndroidManifest"; exit 1; }

echo "Android preparado: ícones do GCP-Mail e margens das barras do sistema ($main)"
