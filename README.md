# Aurora Mail ✉️

Deine eigene Desktop-Mail-App für Windows: dunkles Glas-Design und alle Konten an einem Ort.
Unterstützt **Gmail, Outlook/Hotmail/Microsoft 365, Hostpoint, Bluewin, GMX, WEB.DE, iCloud, Yahoo**
und **jede andere Adresse mit IMAP/SMTP**. Bei eigenen Domains sucht die App die Server automatisch.

---

## 🚀 Bauen (Windows)

1. **Node.js LTS** installieren: https://nodejs.org (einmalig)
2. Doppelklick auf **`build.bat`**
3. Im Ordner `dist` liegen danach:
   - `Aurora Mail Setup 1.0.0.exe`: Installer mit Startmenü- und Desktop-Verknüpfung
   - `AuroraMail-Portable-1.0.0.exe`: läuft ohne Installation, z. B. vom USB-Stick

Zum schnellen Testen ohne Build: **`start.bat`**

> Windows SmartScreen meldet beim ersten Start evtl. «Unbekannter Herausgeber», weil die App nicht signiert ist.
> Dann auf → *Weitere Informationen* → *Trotzdem ausführen* klicken.

---

## 🔑 Konten verbinden

| Anbieter | So meldest du dich an |
|---|---|
| **Hostpoint** | E-Mail-Adresse + Postfach-Passwort. Fertig. |
| **Bluewin, GMX, WEB.DE** | E-Mail + Passwort (bei GMX/WEB.DE zuerst IMAP in den Web-Einstellungen aktivieren) |
| **Gmail** | **App-Passwort** (am einfachsten, siehe unten) oder «Mit Google anmelden» |
| **Outlook / Hotmail / M365** | «Mit Microsoft anmelden». Dafür braucht es einmalig eine Client-ID (siehe unten). |
| **iCloud / Yahoo** | App-spezifisches Passwort aus den Kontoeinstellungen |
| **Eigene Domain** | «Andere / eigene Domain» wählen und die Adresse eintippen. Die Server werden gesucht (MX-Eintrag + Mozilla-Datenbank). |

### Gmail mit App-Passwort (empfohlen)
1. https://myaccount.google.com/security → **2-Faktor-Authentifizierung** einschalten
2. https://myaccount.google.com/apppasswords → App-Passwort erstellen (Name z. B. «Aurora Mail»)
3. Das 16-stellige Passwort in Aurora Mail beim Gmail-Konto eintragen

### Outlook / Hotmail / Microsoft 365 (OAuth)
Microsoft erlaubt bei Outlook.com keine normalen Passwörter mehr für IMAP. Deshalb registrierst du einmalig deine eigene «App»:

1. https://portal.azure.com → **Microsoft Entra ID** → **App-Registrierungen** → **Neue Registrierung**
2. Name: `Aurora Mail`
   Unterstützte Kontotypen: **«Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten»**
3. Umleitungs-URI: Plattform **«Öffentlicher Client/nativ (mobil & Desktop)»** → `http://localhost`
4. **Registrieren**. Danach unter *Authentifizierung* die Option **«Öffentliche Clientflows zulassen» = Ja** setzen.
5. Die **Anwendungs-ID (Client-ID)** kopieren
6. In Aurora Mail: ⚙️ **Einstellungen** → *Microsoft Client-ID* einfügen → Speichern
7. Konto hinzufügen → Outlook → **Mit Microsoft anmelden**. Der Browser öffnet sich, danach bist du verbunden.

### Gmail mit Google-Login (OAuth, optional)
1. https://console.cloud.google.com → neues Projekt
2. *APIs & Dienste* → **OAuth-Zustimmungsbildschirm** → Extern → deine Adresse als **Testnutzer** eintragen
3. *Anmeldedaten* → **OAuth-Client-ID erstellen** → Typ **Desktop-App**
4. Client-ID + Client-Secret in Aurora Mail unter ⚙️ Einstellungen eintragen

---

## ✨ Funktionen

- Mehrere Konten gleichzeitig, jedes mit eigener Farbe
- Alle Ordner (Posteingang, Gesendet, Entwürfe, Spam, Archiv, Papierkorb, eigene Ordner)
- Lesen, Antworten, Allen antworten, Weiterleiten, Anhänge senden und speichern
- Formatierter Editor (fett, kursiv, Listen, Links)
- Suche in Betreff, Absender und Empfänger
- Desktop-Benachrichtigungen bei neuen Mails (Prüfung alle 90 Sekunden)
- Gesendete Mails werden automatisch im «Gesendet»-Ordner abgelegt

### Tastenkürzel
| Taste | Aktion |
|---|---|
| `N` | Neue Nachricht |
| `R` | Antworten |
| `F` | Weiterleiten |
| `E` | Archivieren |
| `Entf` | Löschen (in den Papierkorb) |
| `↑` `↓` / `J` `K` | Vorherige / nächste Mail |
| `/` | Suchen |
| `F5` | Aktualisieren |
| `Strg + Enter` | Senden (im Editor) |
| `Esc` | Fenster schliessen |

---

## 🔒 Sicherheit & Datenschutz

- Passwörter und Tokens werden mit **Windows DPAPI** verschlüsselt gespeichert (Electron `safeStorage`). Nur dein Windows-Benutzer kann sie lesen.
- Speicherort: `%APPDATA%\Aurora Mail\`
- Mails werden in einer abgeschotteten Ansicht ohne JavaScript angezeigt.
- **Externe Bilder (Tracking-Pixel) werden standardmässig blockiert.** Du kannst sie pro Mail oder in den Einstellungen generell erlauben.
- Links öffnen immer in deinem normalen Browser.
- Die App spricht nur direkt mit deinem Mailserver. Es gibt keinen Zwischenserver und keine Cloud.

---

## 🛠️ Projektstruktur

```
build.bat            → baut Installer + Portable-EXE
start.bat            → startet die App im Entwicklungsmodus
src/main.js          → IMAP/SMTP, OAuth, Speicher, Benachrichtigungen
src/providers.js     → Servereinstellungen der Anbieter (hier kannst du weitere ergänzen)
src/preload.js       → sichere Brücke zwischen Oberfläche und Hintergrund
src/renderer/        → Oberfläche (HTML, CSS, JS)
build/icon.png       → App-Icon
```

## ❓ Probleme

- **«IMAP-Anmeldung fehlgeschlagen»**: Passwort prüfen. Bei Gmail, iCloud und Yahoo braucht es ein App-Passwort. Bei GMX und WEB.DE muss IMAP aktiviert sein.
- **Eigene Domain wird nicht gefunden**: Unter «Servereinstellungen (erweitert)» die Server selbst eintragen. Die Daten stehen in der Hilfe deines Hosters.
- **Build-Fehler**: Den Ordner `node_modules` löschen und `build.bat` erneut ausführen.
