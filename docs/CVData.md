# CV data (JSONL)

The backend reads general information for the interactive CV from a locally customisable JSONL file: profile, career stations, skills, projects and FAQ. At this stage it loads and validates the data at start and derives only the approved display name for the start page title from it (section 4). There are no embeddings, no indexing in Qdrant, no model connection and no public output of other fields. The site itself is still static and shows the marked sample data from `src/demoData.ts` ([Configuration.md](./Configuration.md), section 2).

## 1. Files and storage

| File | Location | In Git |
| :--- | :--- | :--- |
| Template with fictional examples | `server/examples/cv.example.jsonl` | yes, as the only JSONL file (`!/server/examples/cv.example.jsonl` in `.gitignore`) |
| Your own data file | outside the Git working tree, for example `<data-directory>/cv.jsonl` | no, it is not in the working tree |
| Local copy for development (optional) | `data/cv.jsonl` in the working tree | no, `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |

The server configuration names the path of your own file in `CV_FILE`. The path is absolute or relative to the working directory of the backend. Without `CV_FILE` or if the file is missing, the backend loads the template. The template approves no name; with it, the start page shows the sample name "Alex Beispiel".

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
| `publish` | no | Object | Approvals for publication. So far only `displayName` (`true` or `false`). If missing, nothing is approved |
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

### 3.3 `skill`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"skill"` | Record type |
| `id` | yes | ID | Unique ID that projects refer to |
| `name` | yes | Text | Name of the skill |
| `category` | no | Text | Group, for example "Programmierung" |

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

### 3.5 `faq`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"faq"` | Record type |
| `id` | yes | ID | Unique ID |
| `question` | yes | Text | Question |
| `answer` | yes | Text | Answer |

## 4. Display name for the start page title

Of all the data, the backend publishes only one value: the name for the start page title. From a valid file of your own this is the display name, and only if it is explicitly approved for publication. All other fields, including `name`, stay internal.

| Data | Start page title |
| :--- | :--- |
| `CV_FILE` not set or file missing (template) | Sample name "Alex Beispiel" |
| Your own file with `displayName` and `"publish": {"displayName": true}` | the display name from `displayName` |
| Your own file without `publish`, with `"publish": {}` or `"publish": {"displayName": false}` | Sample name "Alex Beispiel" |
| Your own file with approval but without `displayName` | Sample name "Alex Beispiel" |
| Your own file invalid | nothing: the backend takes over no data and does not start (section 6) |

The backend prints the name at start (`startPageName` in `server/startPage.ts`). The static site does not query the backend yet. It therefore always shows the sample data and names the sample name in the "Profil" view with the note "fiktiver Beispielname" (fictional sample name). The sample name is defined in `EXAMPLE_DISPLAY_NAME` (`server/startPage.ts`) and in `EXAMPLE_NAME` (`src/demoData.ts`). Tests compare both with the template.

## 5. Example to adapt

A small file of your own with fictional values. The display name is approved, the full name is not:

```jsonl
{"type":"profile","id":"profil","name":"Kim Muster","displayName":"Kim M.","publish":{"displayName":true},"title":"Projektleitung","summary":"Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten."}
{"type":"station","id":"station-musterwerk","title":"Projektleitung","organization":"Musterwerk AG","from":"2020-02","description":"Fiktiv: Leitung eines Teams von acht Personen."}
{"type":"skill","id":"planung","name":"Projektplanung","category":"Methoden"}
{"type":"project","id":"umzug-rechenzentrum","title":"Umzug des Rechenzentrums","summary":"Fiktiv: Umzug ohne Ausfallzeit geplant und begleitet.","year":2023,"skills":["planung"]}
{"type":"faq","id":"faq-teamgroesse","question":"Wie groß waren deine Teams?","answer":"Fiktiv: zwischen drei und zwölf Personen."}
```

The sample values are German like the site. At start the backend then reports (backend messages are German):

```text
Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 1 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim M.“.
```

With `"publish": {"displayName": false}` the line instead ends with `Titel der Startseite: Beispielname „Alex Beispiel“, weil kein Anzeigename zur Veröffentlichung freigegeben ist.`

## 6. Validation and error messages

The backend validates the whole file before it takes over anything. If a line or a cross-reference is faulty, it takes over no record, not even the valid lines, and does not fall back to the template either. A faulty file of your own should stand out instead of being hidden by sample data. The start then ends with exit code `3` before Qdrant is queried.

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
- **Static build and deployment:** `bun build` bundles only what `index.html` includes. Neither `server/` nor `data/` nor the file from `CV_FILE` reach `dist/`. `.vercelignore` excludes `data/` and all JSONL files from uploads, including the template, which the build does not need.
- **Logs:** The backend output names the origin, the number of records per type and the name for the start page title, so from a file of your own at most the approved display name. Paths and values of other fields appear neither in messages nor in errors.
- **CI:** The tests use only fictional files in temporary directories outside the working tree. No job uploads artefacts ([Configuration.md](./Configuration.md), section 7).
- **Container:** The backend container sees only `./server` and the directory from `CV_DIR`, both read-only.
- **Qdrant and future index data:** The Qdrant data store and snapshots live in Docker volumes. Future index or embedding files belong in `data/` or outside the working tree; `embeddings/`, `*.npy` and `*.faiss` are ignored in addition ([Configuration.md](./Configuration.md), section 10.4).

The related tests are described in [Tests.md](./Tests.md), section 5.2.
