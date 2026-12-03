# Lebenslaufdaten (JSONL)

Das Backend liest allgemeine Angaben für den interaktiven Lebenslauf aus einer lokal anpassbaren JSONL-Datei: Profil, berufliche Stationen, Fähigkeiten, Projekte und FAQ. In dieser Stufe lädt und prüft es die Daten beim Start und gibt aus ihnen nur den freigegebenen Anzeigenamen für den Titel der Startseite aus (Abschnitt 4). Es gibt keine Embeddings, keine Indexierung in Qdrant, keine Modellanbindung und keine öffentliche Ausgabe weiterer Felder. Die Seite selbst ist weiter statisch und zeigt die gekennzeichneten Beispieldaten aus `src/demoData.ts` ([Konfiguration.md](./Konfiguration.md), Abschnitt 2).

## 1. Dateien und Ablage

| Datei | Ort | In Git |
| :--- | :--- | :--- |
| Vorlage mit fiktiven Beispielen | `server/examples/cv.example.jsonl` | ja, als einzige JSONL-Datei (`!/server/examples/cv.example.jsonl` in `.gitignore`) |
| Eigene Datendatei | außerhalb des Git-Arbeitsbaums, zum Beispiel `<Datenverzeichnis>/cv.jsonl` | nein, liegt nicht im Arbeitsbaum |
| Lokale Kopie für die Entwicklung (optional) | `data/cv.jsonl` im Arbeitsbaum | nein, `/data/` und `*.jsonl` in `.gitignore` und `.vercelignore` |

Den Pfad der eigenen Datei nennt die Serverkonfiguration in `CV_FILE`. Der Pfad ist absolut oder relativ zum Arbeitsverzeichnis des Backends. Ohne `CV_FILE` oder wenn die Datei fehlt, lädt das Backend die Vorlage. Die Vorlage gibt keinen Namen frei, die Startseite zeigt mit ihr den Beispielnamen „Alex Beispiel“.

## 2. Eigene Datei einrichten

1. Die Vorlage an einen Ort außerhalb des Arbeitsbaums kopieren:

   ```sh
   mkdir -p <Datenverzeichnis>
   cp server/examples/cv.example.jsonl <Datenverzeichnis>/cv.jsonl
   ```

2. Die Kopie mit einem Editor in UTF-8 anpassen (Abschnitte 3 und 5). Die Vorlage im Repository bleibt unverändert.
3. Den Pfad in der Serverkonfiguration setzen:
   - **Mit `compose.yaml`:** In `.env` das Verzeichnis eintragen, zum Beispiel `CV_DIR=<Datenverzeichnis>`. Compose bindet es schreibgeschützt unter `/data` in den Backend-Container ein und setzt `CV_FILE=/data/cv.jsonl`. Die Datei muss dort `cv.jsonl` heißen. Ohne `CV_DIR` bleibt `CV_FILE` leer.
   - **Direkt mit Bun:** `CV_FILE=<Datenverzeichnis>/cv.jsonl` in der Umgebung von `bun server/main.ts` setzen.
4. Das Backend starten (`docker compose run --rm backend` oder `bun server/main.ts`) und die erste Zeile der Ausgabe prüfen (Abschnitt 6).

## 3. Format

- **Kodierung:** UTF-8. Ein Byte-Order-Mark am Dateianfang ist erlaubt, ungültige Bytefolgen sind ein Fehler.
- **Zeilen:** Jede Zeile enthält genau einen vollständigen JSON-Datensatz, also ein Objekt in einer Zeile. Zeilenenden `\n` oder `\r\n`. Leere Zeilen werden übergangen und zählen bei den Zeilennummern mit. Kommentare gibt es in JSONL nicht.
- **Größe:** höchstens 1 MiB.
- **Typ:** Jeder Datensatz hat das Feld `type` mit `profile`, `station`, `skill`, `project` oder `faq`.
- **Felder:** Pflichtfelder müssen vorhanden sein, optionale Felder dürfen fehlen. `null` ist kein gültiger Wert, ein optionales Feld wird stattdessen weggelassen. Felder, die der Typ nicht kennt, sind Fehler. So fallen Tippfehler wie `displayname` auf.
- **IDs:** `id` besteht aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen (`station-beispiel-gmbh`) und kommt in der Datei nur einmal vor, auch über Typen hinweg.
- **Texte:** nicht leer. Leerzeichen am Anfang und Ende werden entfernt.
- **Anzahl:** genau ein Datensatz `profile`, von den übrigen Typen beliebig viele.

### 3.1 `profile`

| Feld | Pflicht | Typ | Bedeutung |
| :--- | :--- | :--- | :--- |
| `type` | ja | `"profile"` | Typ des Datensatzes |
| `id` | ja | ID | Eindeutige ID |
| `name` | ja | Text | Vollständiger Name. Bleibt intern |
| `displayName` | nein | Text in einer Zeile, höchstens 80 Zeichen, ohne Steuerzeichen | Anzeigename für den Titel der Startseite. Öffentlich nur mit Freigabe |
| `publish` | nein | Objekt | Freigaben zur Veröffentlichung. Bisher nur `displayName` (`true` oder `false`). Fehlt es, ist nichts freigegeben |
| `title` | ja | Text | Berufsbezeichnung oder Überschrift des Profils |
| `location` | nein | Text | Ort |
| `summary` | ja | Text | Kurzprofil |

### 3.2 `station`

| Feld | Pflicht | Typ | Bedeutung |
| :--- | :--- | :--- | :--- |
| `type` | ja | `"station"` | Typ des Datensatzes |
| `id` | ja | ID | Eindeutige ID |
| `title` | ja | Text | Rolle oder Abschluss |
| `organization` | ja | Text | Arbeitgeber, Hochschule oder Schule |
| `location` | nein | Text | Ort |
| `from` | ja | Monat `JJJJ-MM` | Beginn |
| `to` | nein | Monat `JJJJ-MM` | Ende, nicht vor `from`. Fehlt es, dauert die Station an |
| `description` | ja | Text | Aufgaben und Ergebnisse |

### 3.3 `skill`

| Feld | Pflicht | Typ | Bedeutung |
| :--- | :--- | :--- | :--- |
| `type` | ja | `"skill"` | Typ des Datensatzes |
| `id` | ja | ID | Eindeutige ID, auf die Projekte verweisen |
| `name` | ja | Text | Bezeichnung der Fähigkeit |
| `category` | nein | Text | Gruppe, zum Beispiel „Programmierung“ |

### 3.4 `project`

| Feld | Pflicht | Typ | Bedeutung |
| :--- | :--- | :--- | :--- |
| `type` | ja | `"project"` | Typ des Datensatzes |
| `id` | ja | ID | Eindeutige ID |
| `title` | ja | Text | Name des Projekts |
| `summary` | ja | Text | Kurzbeschreibung |
| `role` | nein | Text | Eigene Rolle |
| `year` | nein | ganze Zahl von `1900` bis `2100` | Jahr |
| `skills` | nein | Liste von IDs | Fähigkeiten aus derselben Datei, jede als Datensatz `skill` vorhanden |

### 3.5 `faq`

| Feld | Pflicht | Typ | Bedeutung |
| :--- | :--- | :--- | :--- |
| `type` | ja | `"faq"` | Typ des Datensatzes |
| `id` | ja | ID | Eindeutige ID |
| `question` | ja | Text | Frage |
| `answer` | ja | Text | Antwort |

## 4. Anzeigename für den Titel der Startseite

Aus allen Daten gibt das Backend nur einen Wert öffentlich aus: den Namen für den Titel der Startseite. Aus einer gültigen eigenen Datei ist das der Anzeigename, und nur, wenn er ausdrücklich zur Veröffentlichung freigegeben ist. Alle übrigen Felder, auch `name`, bleiben intern.

| Daten | Titel der Startseite |
| :--- | :--- |
| `CV_FILE` nicht gesetzt oder Datei fehlt (Vorlage) | Beispielname „Alex Beispiel“ |
| Eigene Datei mit `displayName` und `"publish": {"displayName": true}` | der Anzeigename aus `displayName` |
| Eigene Datei ohne `publish`, mit `"publish": {}` oder `"publish": {"displayName": false}` | Beispielname „Alex Beispiel“ |
| Eigene Datei mit Freigabe, aber ohne `displayName` | Beispielname „Alex Beispiel“ |
| Eigene Datei ungültig | nichts: Das Backend übernimmt keine Daten und startet nicht (Abschnitt 6) |

Das Backend gibt den Namen beim Start in seiner Ausgabe aus (`startPageName` in `server/startPage.ts`). Die statische Seite fragt das Backend noch nicht an. Sie zeigt deshalb immer die Beispieldaten und nennt in der Ansicht „Profil“ den Beispielnamen mit dem Hinweis „fiktiver Beispielname“. Der Beispielname steht in `EXAMPLE_DISPLAY_NAME` (`server/startPage.ts`) und in `EXAMPLE_NAME` (`src/demoData.ts`). Tests gleichen beide mit der Vorlage ab.

## 5. Beispiel zum Anpassen

Eine kleine eigene Datei mit fiktiven Werten. Der Anzeigename ist freigegeben, der vollständige Name nicht:

```jsonl
{"type":"profile","id":"profil","name":"Kim Muster","displayName":"Kim M.","publish":{"displayName":true},"title":"Projektleitung","summary":"Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten."}
{"type":"station","id":"station-musterwerk","title":"Projektleitung","organization":"Musterwerk AG","from":"2020-02","description":"Fiktiv: Leitung eines Teams von acht Personen."}
{"type":"skill","id":"planung","name":"Projektplanung","category":"Methoden"}
{"type":"project","id":"umzug-rechenzentrum","title":"Umzug des Rechenzentrums","summary":"Fiktiv: Umzug ohne Ausfallzeit geplant und begleitet.","year":2023,"skills":["planung"]}
{"type":"faq","id":"faq-teamgroesse","question":"Wie groß waren deine Teams?","answer":"Fiktiv: zwischen drei und zwölf Personen."}
```

Beim Start meldet das Backend dann:

```text
Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 1 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim M.“.
```

Mit `"publish": {"displayName": false}` endet die Zeile stattdessen mit `Titel der Startseite: Beispielname „Alex Beispiel“, weil kein Anzeigename zur Veröffentlichung freigegeben ist.`

## 6. Prüfung und Fehlermeldungen

Das Backend prüft die ganze Datei, bevor es etwas übernimmt. Ist eine Zeile oder ein Querbezug fehlerhaft, übernimmt es keinen Datensatz, auch nicht die gültigen Zeilen, und fällt auch nicht auf die Vorlage zurück. Eine fehlerhafte eigene Datei soll auffallen, statt durch Beispieldaten verdeckt zu werden. Der Start endet dann mit Exit-Code `3`, bevor Qdrant angefragt wird.

| Lage | Verhalten |
| :--- | :--- |
| `CV_FILE` nicht gesetzt oder leer | Vorlage, Meldung „weil CV_FILE nicht gesetzt ist“ |
| Datei aus `CV_FILE` fehlt, auch wenn ihr Verzeichnis fehlt | Vorlage, Meldung „weil die Datei aus CV_FILE fehlt“ |
| Datei gültig | eigene Daten |
| Datei ungültig, kein Dateipfad, nicht lesbar oder größer als 1 MiB | keine Daten, Fehlerliste, Exit-Code `3` |

Jeder Fehler nennt Zeile und Feld, aber keinen Wert aus der Datei, auch keine ID. Unbekannte Feldnamen erscheinen nur, wenn sie wie ein Feldname aussehen (Buchstaben, Ziffern, Unterstrich). Das Backend nennt höchstens 20 Fehler und dazu die Zahl der übrigen. Beispiel:

```text
Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 3 Fehler:
- Zeile 3: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein.
- Zeile 4, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein.
- Zeile 5, Feld „answer“: fehlt.
```

Weitere Meldungen sind etwa `Zeile 2, Feld „to“: liegt vor dem Monat in „from“.`, `Zeile 7, Feld „id“: kommt schon in Zeile 3 vor.`, `Zeile 9, Feld „skills[1]“: verweist auf keine Fähigkeit in dieser Datei.` und `Datei: enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben.` Querbezüge wie Verweise auf Fähigkeiten prüft das Backend erst, wenn alle Zeilen gültig sind, damit keine Folgefehler entstehen.

## 7. Schutz der eigenen Daten

- **Git:** Die eigene Datei liegt außerhalb des Arbeitsbaums. Eine Kopie unter `data/` und jede andere JSONL-Datei im Arbeitsbaum ignoriert Git (`/data/`, `*.jsonl`). Versioniert ist nur die Vorlage.
- **Statischer Build und Deployment:** `bun build` bündelt nur, was `index.html` einbindet. Weder `server/` noch `data/` noch die Datei aus `CV_FILE` gelangen nach `dist/`. `.vercelignore` schließt `data/` und alle JSONL-Dateien vom Hochladen aus, auch die Vorlage, die der Build nicht braucht.
- **Protokolle:** Die Ausgabe des Backends nennt Herkunft, Zahl der Datensätze je Typ und den Namen für den Titel der Startseite, aus einer eigenen Datei also höchstens den freigegebenen Anzeigenamen. Pfade und Werte anderer Felder erscheinen weder in Meldungen noch in Fehlern.
- **CI:** Die Tests nutzen nur fiktive Dateien in temporären Verzeichnissen außerhalb des Arbeitsbaums. Kein Job lädt Artefakte hoch ([Konfiguration.md](./Konfiguration.md), Abschnitt 7).
- **Container:** Der Backend-Container sieht nur `./server` und das Verzeichnis aus `CV_DIR`, beides schreibgeschützt.
- **Qdrant und künftige Indexdaten:** Datenspeicher und Snapshots von Qdrant liegen in Docker-Volumes. Künftige Index- oder Embedding-Dateien gehören nach `data/` oder außerhalb des Arbeitsbaums, `embeddings/`, `*.npy` und `*.faiss` sind zusätzlich ignoriert ([Konfiguration.md](./Konfiguration.md), Abschnitt 10.4).

Die Tests dazu stehen in [Tests.md](./Tests.md), Abschnitt 5.2.
