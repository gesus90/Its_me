# CV data (JSONL)

The backend reads general information for the interactive CV from a locally customisable JSONL file: profile, career stations, skills, projects and FAQ. At this stage it loads and validates the data at start and derives only the approved display name for the start page title from it (section 4). The build writes this one value into the delivered HTML. In addition, the manually started RAG import embeds records that are approved for the public chat with a local model and stores them in Qdrant (section 8). It reads files in the same format from its own data directory, never the file from `CV_FILE` or the template on its own. There is no answer model yet and no public output of other fields. Apart from the name, the site is still static and shows the marked sample data from `src/demoData.ts` ([Configuration.md](./Configuration.md), section 2).

## 1. Files and storage

| File | Location | In Git |
| :--- | :--- | :--- |
| Template with fictional examples | `server/examples/cv.example.jsonl` | yes, as the only JSONL file (`!/server/examples/cv.example.jsonl` in `.gitignore`) |
| Your own data file | outside the Git working tree, for example `<data-directory>/cv.jsonl` | no, it is not in the working tree |
| Local copy for development (optional) | `data/cv.jsonl` in the working tree | no, `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |

The server configuration names the path of your own file in `CV_FILE`. The path is absolute or relative to the working directory of the backend. Without `CV_FILE` or if the file is missing, the backend loads the template. With it, the start page shows the fictional name "Max Beispiel", marked with the pill "Beispieldaten".

## 2. Setting up your own file

1. Copy the template to a location outside the working tree:

   ```sh
   mkdir -p <data-directory>
   cp server/examples/cv.example.jsonl <data-directory>/cv.jsonl
   ```

2. Edit the copy with an editor in UTF-8 (sections 3 and 5). The template in the repository stays unchanged.
3. Set the path in the server configuration:
   - **With `compose.yaml`:** Enter the directory in `.env`, for example `CV_DIR=<data-directory>`. Compose mounts it read-only at `/data` in the backend container and sets `CV_FILE=/data/cv.jsonl`. The file must be called `cv.jsonl` there. Without `CV_DIR`, `CV_FILE` stays empty.
   - **Directly with Bun:** Set `CV_FILE=<data-directory>/cv.jsonl` in the environment of `bun server/main.ts`.
4. Start the backend (`docker compose run --rm backend` or `bun server/main.ts`) and check the first line of the output (section 6).
5. Build the site with the same path so that the start page title names you: `CV_FILE=<data-directory>/cv.jsonl bun run build`. The build prints `Vorrendern: Titel der Startseite: …` with the case from section 4.

## 3. Format

- **Encoding:** UTF-8. A byte order mark at the start of the file is allowed; invalid byte sequences are an error.
- **Lines:** Every line contains exactly one complete JSON record, that is, one object on one line. Line endings `\n` or `\r\n`. Empty lines are skipped and count towards the line numbers. JSONL has no comments.
- **Size:** at most 1 MiB.
- **Type:** Every record has the field `type` with `profile`, `station`, `skill`, `project` or `faq`.
- **Fields:** Required fields must be present; optional fields may be missing. `null` is not a valid value; omit an optional field instead. Fields the type does not know are errors. This way typos such as `displayname` stand out.
- **IDs:** `id` consists of lower-case letters, digits and single hyphens (`station-beispiel-gmbh`) and occurs only once in the file, also across types.
- **Texts:** not empty. Leading and trailing whitespace is removed.
- **Count:** exactly one `profile` record, any number of the other types.

### 3.1 `profile`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"profile"` | Record type |
| `id` | yes | ID | Unique ID |
| `name` | yes | Text | Full name. Stays internal |
| `displayName` | no | Single-line text, at most 80 characters, no control characters | Display name for the start page title. Public only when approved |
| `publish` | no | Object | Approvals for publication: `displayName` (`true` or `false`) for the start page title and `chat` (`true` or `false`) for the public chat (section 8). If missing, nothing is approved |
| `title` | yes | Text | Job title or heading of the profile |
| `location` | no | Text | Location |
| `summary` | yes | Text | Short profile |

### 3.2 `station`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"station"` | Record type |
| `id` | yes | ID | Unique ID |
| `title` | yes | Text | Role or degree |
| `organization` | yes | Text | Employer, university or school |
| `location` | no | Text | Location |
| `from` | yes | Month `YYYY-MM` | Start |
| `to` | no | Month `YYYY-MM` | End, not before `from`. If missing, the station is ongoing |
| `description` | yes | Text | Tasks and results |
| `publish` | no | Object | Approval for the public chat: `chat` (`true` or `false`, section 8). If missing, the record stays internal |

### 3.3 `skill`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"skill"` | Record type |
| `id` | yes | ID | Unique ID that projects refer to |
| `name` | yes | Text | Name of the skill |
| `category` | no | Text | Group, for example "Programmierung" |
| `publish` | no | Object | Approval for the public chat: `chat` (`true` or `false`, section 8). If missing, the record stays internal |

### 3.4 `project`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"project"` | Record type |
| `id` | yes | ID | Unique ID |
| `title` | yes | Text | Name of the project |
| `summary` | yes | Text | Short description |
| `role` | no | Text | Your own role |
| `year` | no | Integer from `1900` to `2100` | Year |
| `skills` | no | List of IDs | Skills from the same file, each present as a `skill` record |
| `publish` | no | Object | Approval for the public chat: `chat` (`true` or `false`, section 8). If missing, the record stays internal |

### 3.5 `faq`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"faq"` | Record type |
| `id` | yes | ID | Unique ID |
| `question` | yes | Text | Question |
| `answer` | yes | Text | Answer |
| `publish` | no | Object | Approval for the public chat: `chat` (`true` or `false`, section 8). If missing, the record stays internal |

## 4. Display name for the start page title

Of all the data, the backend publishes only one value: the name for the start page title. From a valid file of your own this is the display name, and only if it is explicitly approved for publication with `publish.displayName`. All other fields, including `name`, stay internal.

| Case | Data | Start page title |
| :--- | :--- | :--- |
| A | `CV_FILE` not set or file missing (template) | "Hallo, ich bin Max Beispiel." with the fictional name in the gradient and the pill "Beispieldaten" next to the pill "Antworten nur aus freigegebenen Quellen" |
| B | Your own file with `displayName` and `"publish": {"displayName": true}` | "Hallo, ich bin <displayName>." with the name in the gradient, without the pill "Beispieldaten" |
| C | Your own file without `publish`, with `"publish": {}`, with `"publish": {"displayName": false}` or with approval but without `displayName` | the neutral title "Frag mich, was du wissen möchtest." without gradient and without a gap. The fictional name never appears, so that a real page does not show up with a sample name |
| – | Your own file invalid | nothing: the backend takes over no data and does not start, the build stops (section 6) |

`startPageName` in `server/startPage.ts` decides the case. The backend prints it at start; the build asks for it with `loadStartPageName`, which reads `CV_FILE` from the server configuration of the build process, and writes only the name into `dist/index.html`: into the title in both languages, into the document title and description, and into the attributes `data-start-name` and `data-display-name` of the root element, from which the browser reads it back. The name is therefore already in the delivered HTML, and the title does not change while loading. If the person provides a portrait for the start page, the approved display name also forms its alternative text ("Porträt von <Name> mit offenen Händen"); in cases A and C the alternative text stays empty ([DESIGN.md](../DESIGN.md), section 4, portrait). The CV file itself stays on the server and never reaches the build. Without `CV_FILE` the build does not read the template at all; the fictional name is fixed in `EXAMPLE_DISPLAY_NAME` (`server/startPage.ts`) and in `EXAMPLE_NAME` (`src/demoData.ts`), and tests compare both with the template. The development server (`bun run dev`) reads no server configuration and always shows case A.

Only in case A does the "Profil" view show the fictional sample profile from `src/profile.ts` under the sample name, marked with the pill "Beispieldaten" and a short profile that starts with "Fiktives Profil:". In cases B and C the profile shows only the approved name, or the heading "Profil" without one; facts, strengths, work samples and the journey "Von der Schule bis heute" stay omitted, because the format has no approval for the profile yet and no other field of your file is public ([DESIGN.md](../DESIGN.md), section 12). The other sample data of the site (demo answers, areas, CV) stays marked as such in all three cases.

## 5. Example to adapt

A small file of your own with fictional values. The display name is approved, the full name is not. The station, the project and the FAQ entry are approved for the public chat (section 8), the profile and the skill are not:

```jsonl
{"type":"profile","id":"profil","name":"Kim Muster","displayName":"Kim M.","publish":{"displayName":true},"title":"Projektleitung","summary":"Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten."}
{"type":"station","id":"station-musterwerk","title":"Projektleitung","organization":"Musterwerk AG","from":"2020-02","description":"Fiktiv: Leitung eines Teams von acht Personen.","publish":{"chat":true}}
{"type":"skill","id":"planung","name":"Projektplanung","category":"Methoden"}
{"type":"project","id":"umzug-rechenzentrum","title":"Umzug des Rechenzentrums","summary":"Fiktiv: Umzug ohne Ausfallzeit geplant und begleitet.","year":2023,"skills":["planung"],"publish":{"chat":true}}
{"type":"faq","id":"faq-teamgroesse","question":"Wie groß waren deine Teams?","answer":"Fiktiv: zwischen drei und zwölf Personen.","publish":{"chat":true}}
```

The sample values are German like the site. At start the backend then reports (backend messages are German):

```text
Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 1 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim M.“.
```

With `"publish": {"displayName": false}` the line instead ends with `Titel der Startseite: neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist.` A build with this file prints the same title message after `Vorrendern:`.

## 6. Validation and error messages

The backend validates the whole file before it takes over anything. If a line or a cross-reference is faulty, it takes over no record, not even the valid lines, and does not fall back to the template either. A faulty file of your own should stand out instead of being hidden by sample data. The start then ends with exit code `3` before Qdrant is queried. A build with such a file stops with the same error list instead of delivering a page with a wrong name.

| Situation | Behaviour |
| :--- | :--- |
| `CV_FILE` not set or empty | Template, message "weil CV_FILE nicht gesetzt ist" |
| File from `CV_FILE` missing, also if its directory is missing | Template, message "weil die Datei aus CV_FILE fehlt" |
| File valid | your own data |
| File invalid, not a file path, not readable or larger than 1 MiB | no data, list of errors, exit code `3` |

Every error names line and field, but no value from the file, not even an ID. Unknown field names appear only if they look like a field name (letters, digits, underscore). The backend lists at most 20 errors plus the number of remaining ones. Example:

```text
Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 3 Fehler:
- Zeile 3: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein.
- Zeile 4, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein.
- Zeile 5, Feld „answer“: fehlt.
```

Further messages are for example `Zeile 2, Feld „to“: liegt vor dem Monat in „from“.`, `Zeile 7, Feld „id“: kommt schon in Zeile 3 vor.`, `Zeile 9, Feld „skills[1]“: verweist auf keine Fähigkeit in dieser Datei.` and `Datei: enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben.` The backend checks cross-references such as references to skills only once all lines are valid, so that no follow-up errors arise.

## 7. Protection of your own data

- **Git:** Your own file lives outside the working tree. Git ignores a copy under `data/` and any other JSONL file in the working tree (`/data/`, `*.jsonl`). Only the template is versioned.
- **Static build and deployment:** `bun build` bundles only what `index.html` includes. Neither `server/` nor `data/` nor the file from `CV_FILE` reach `dist/`. Pre-rendering reads the file from `CV_FILE` on the build machine and writes only the approved display name into `dist/index.html` (section 4). `.vercelignore` excludes `data/` and all JSONL files from uploads, including the template, which the build does not need without `CV_FILE`.
- **Logs:** The backend output names the origin, the number of records per type and the name for the start page title, so from a file of your own at most the approved display name. The build prints only the title message. Paths and values of other fields appear neither in messages nor in errors.
- **CI:** The tests use only fictional files in temporary directories outside the working tree. No job uploads artefacts ([Configuration.md](./Configuration.md), section 7).
- **Container:** The backend container sees only `./server` and the directory from `CV_DIR`, both read-only.
- **Qdrant and index data:** The Qdrant data store and snapshots live in Docker volumes. The texts and embeddings of entries approved for the chat exist only there; the RAG import writes no embedding files. Future index or embedding files belong in `data/` or outside the working tree; `embeddings/`, `*.npy` and `*.faiss` are ignored in addition ([Configuration.md](./Configuration.md), section 10.4).

The related tests are described in [Tests.md](./Tests.md), section 5.2.

## 8. Approval for the public chat (RAG import)

The RAG import ([Configuration.md](./Configuration.md), section 11) reads every `*.jsonl` file in its data directory (`RAG_DATA_DIR`, by default `~/.local/share/its-me/data`, outside the working tree). Each file follows the format of sections 3.1 to 3.5 and is validated the same way; a single invalid file stops preview and apply without changing anything.

- **Only approved records:** A record is embedded and stored in Qdrant only with `"publish": {"chat": true}`. Without `publish`, with `"publish": {}` or with `"chat": false` it stays internal. The approval for the chat does not approve the display name for the start page, and the other way round.
- **Text per record:** The import stores one text per approved record, built only from fields of that record: the profile with title, location and summary, and with its display name only if `publish.displayName` is also `true`, never with `name`; a station with title, organisation, location, period and description; a skill with name and category; a project with title, role, year, summary and the names of the skills it refers to that are approved for the chat themselves; an FAQ entry with question and answer.
- **Source reference:** Every entry carries the path of the file in the data directory, the record ID and the type, so that a later answer can name its source.
- **Changes:** Changing an approved record updates its entry with the next approved plan; withdrawing the approval (`"chat": false`) or deleting the record removes it. Renaming the file or the record ID replaces the entry with a new one.
- **Template:** The fictional template approves nothing for the chat. The import never reads it on its own, and even a copy in the data directory adds no entry.

Example of an approved FAQ entry:

```jsonl
{"type":"faq","id":"faq-arbeitsweise","question":"Wie arbeitest du am liebsten?","answer":"Fiktiv: in kleinen, geprüften Schritten.","publish":{"chat":true}}
```

Errors are reported with the technical source ID (`q-` and twelve hex digits), line and field, without the file name and without values, for example `Quelle q-bb183bbc58ee, Zeile 3, Feld „publish.chat“: muss true oder false sein.`
