# PagerDuty / Opsgenie

Holen Sie Ihre Bereitschaftsdienste und Vorfälle aus [PagerDuty](https://www.pagerduty.com) und [Opsgenie](https://www.atlassian.com/software/opsgenie) in Gladys: Sehen Sie auf dem Dashboard, wer Bereitschaft hat und welche Vorfälle offen sind, reagieren Sie in einer Szene auf einen neuen Vorfall und alarmieren Sie aus Gladys heraus jemanden, wenn zu Hause etwas schiefläuft (Gefrierschrank zu warm, Wasserleck, Alarm im Serverraum…).

Die Integration nutzt die Cloud-APIs von PagerDuty und Opsgenie: Gladys braucht Internetzugang. Sie funktioniert mit PagerDuty, Opsgenie oder beiden gleichzeitig.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **PagerDuty / Opsgenie** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration, tragen Sie die Konten ein, die Sie nutzen, und speichern Sie. Die Schaltfläche **Verbindung testen** prüft die Schlüssel.

### PagerDuty

- **REST-API-Schlüssel**: liest die Dienste, die offenen Vorfälle, die Dienstpläne und wer Bereitschaft hat. In PagerDuty **Integrations → API Access Keys → Create New API Key**; ein **Nur-Lesen**-Schlüssel genügt. In Europa gehostete Konten wählen die Region **Europa**.
- **Integrationsschlüssel (Events API v2)**, optional: erlaubt den Szenen, Vorfälle auszulösen, zu bestätigen und zu lösen. Öffnen Sie in PagerDuty den Dienst, der die Vorfälle aus Gladys erhalten soll, **Integrations → Add an integration → Events API V2**, und kopieren Sie seinen **Integration Key**.

### Opsgenie

- **API-Schlüssel**: in Opsgenie **Settings → Integrations → Add integration → API**, mit den Rechten **Read** und **Create and Update**. In Europa gehostete Konten wählen die Region **Europa**.

### Aktualisierungsintervall

Wie oft Vorfälle und Bereitschaft gelesen werden, mindestens eine Minute (Standard 60 s). Beide Dienste begrenzen die Zahl der API-Anfragen pro Konto: Wählen Sie einige Minuten, wenn schon viele Werkzeuge dasselbe Konto nutzen.

## Geräte

Der Reiter **Erkennung** listet für jedes Konto:

- **ein Gerät pro PagerDuty-Dienst** und **ein Gerät für das Opsgenie-Konto**: Anzahl der **ausgelösten Vorfälle**, Anzahl der **bestätigten Vorfälle** und Titel des **neuesten offenen Vorfalls**;
- **ein Gerät pro Dienstplan** (PagerDuty oder Opsgenie): **wer gerade Bereitschaft hat**.

Fügen Sie die gewünschten hinzu: Sie behalten ihren Verlauf, und ein in PagerDuty umbenannter Dienst behält sein Gerät. Ein später angelegter Dienst oder Dienstplan erscheint bei der nächsten Aktualisierung.

## Szenen und Dashboards

### Szenenauslöser

- **Neuer Vorfall**: Ein PagerDuty-Vorfall oder ein Opsgenie-Alarm wurde geöffnet.
- **Vorfall bestätigt**: Jemand hat einen offenen Vorfall bestätigt.
- **Vorfall gelöst**: Ein Vorfall wurde gelöst (ein Opsgenie-Alarm geschlossen).
- **Bereitschaft gewechselt**: Auf einem Dienstplan hat jetzt jemand anderes Bereitschaft.

Die Vorfall-Auslöser lassen sich nach Dienst (oder Opsgenie-Konto), Anbieter und Dringlichkeit filtern (die Opsgenie-Prioritäten P1 und P2 gelten als hohe Dringlichkeit). Die Szene kann Titel, Dienst, Dringlichkeit, Anbieter, Schlüssel, Nummer und Link des Vorfalls verwenden. **Bereitschaft gewechselt** liefert den Dienstplan, die Personen jetzt in Bereitschaft und die bisherigen.

Änderungen werden bei jeder Aktualisierung erkannt: Das erste Lesen nach einem Start hält nur die Lage fest, ohne etwas auszulösen.

### Szenenaktionen

- **Vorfall auslösen**: öffnet einen PagerDuty-Vorfall (auf dem Dienst des Integrationsschlüssels) oder einen Opsgenie-Alarm, mit Titel, Details und Schweregrad (kritisch, Fehler, Warnung, Information). Geben Sie einen **Vorfallschlüssel** wie `gefrierschrank-temperatur` an, um denselben Vorfall zu aktualisieren, statt jedes Mal einen neuen zu öffnen. Ausgabe: der Vorfallschlüssel.
- **Vorfall bestätigen** und **Vorfall lösen**: über den Vorfallschlüssel, die Ausgabe von **Vorfall auslösen** oder die Variable `incident_key` eines Auslösers. Bei PagerDuty wirken sie auf die Vorfälle des Dienstes des Integrationsschlüssels.
- **Vorfälle aktualisieren**: liest die Konten sofort. Ausgaben: Anzahl der offenen, ausgelösten und bestätigten Vorfälle.

Beispiel: Steigt die Temperatur des Gefrierschranks über -15 °C, den Vorfall `gefrierschrank-temperatur` auslösen; sinkt sie wieder, ihn lösen.

### Dashboard-Widget

**Bereitschaftsübersicht**: die Zähler der ausgelösten und bestätigten Vorfälle, die offenen Vorfälle (ausgelöste zuerst, mit Link zu jedem), wer pro Dienstplan Bereitschaft hat, das fehlerhafte Konto, falls vorhanden, und eine Schaltfläche **Aktualisieren**.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-pagerduty-opsgenie/issues).
