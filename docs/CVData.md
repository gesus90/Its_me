# CV data (JSONL)

The backend reads general information for the interactive CV from a locally customisable JSONL file: profile, career stations, skills, projects and FAQ. At this stage it loads and validates the data at start. The build derives two public values from it: the approved display name for the start page title (section 4) and the content approved for the "Profil" view, that is target role, short profile, facts, strengths with evidence, work samples and the stations of the journey "Von der Schule bis heute" with the AI images approved for them (section 9). It writes only these values into the delivered HTML. In addition, the manually started RAG import embeds records that are approved for the public chat with a local model and stores them in Qdrant (section 8). It reads files in the same format from its own data directory, never the file from `CV_FILE` or the template on its own. There is no answer model yet and no public output of other fields. Apart from name and profile, the site is still static and shows the marked sample data from `src/demoData.ts`, `src/experience.ts` and, without a file of your own, the sample projects from `src/projects.ts` ([Configuration.md](./Configuration.md), section 2). Projects of a file of your own do not appear under "Projekte" yet: the approval of every project and every medium and the build that takes them over follow separately ([DESIGN.md](../DESIGN.md), section 13); until then the view shows a neutral sentence with a way to the chat.

## 1. Files and storage

| File | Location | In Git |
| :--- | :--- | :--- |
| Template with fictional examples | `server/examples/cv.example.jsonl` | yes, as the only JSONL file (`!/server/examples/cv.example.jsonl` in `.gitignore`) |
| Your own data file | outside the Git working tree, for example `<data-directory>/cv.jsonl` | no, it is not in the working tree |
| Local copy for development (optional) | `data/cv.jsonl` in the working tree | no, `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |
| File for the production build on a host | `published/cv.jsonl` in the production data store (`SITE_DATA_DIR`, [Configuration.md](./Configuration.md), section 13) | no, the data store lies outside every repository |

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
5. Build the site with the same path so that the start page title names you and the profile shows your approved content: `CV_FILE=<data-directory>/cv.jsonl bun run build`. On a production host, put the file into `published/` of the data store instead and publish with the release tool, which refuses to build without it ([Configuration.md](./Configuration.md), section 13). The build prints `Vorrendern: Titel der Startseite: …` with the case from section 4 and `Vorrendern: Profil: …` with the approved profile fields and the number of strengths, work samples and stations of the journey (section 9), without values, and `Vorrendern: Bilder der Reise: …` with the number of approved AI images.

## 3. Format

- **Encoding:** UTF-8. A byte order mark at the start of the file is allowed; invalid byte sequences are an error.
- **Lines:** Every line contains exactly one complete JSON record, that is, one object on one line. Line endings `\n` or `\r\n`. Empty lines are skipped and count towards the line numbers. JSONL has no comments.
- **Size:** at most 1 MiB.
- **Type:** Every record has the field `type` with `profile`, `station`, `skill`, `project` or `faq`.
- **Fields:** Required fields must be present; optional fields may be missing. `null` is not a valid value; omit an optional field instead. Fields the type does not know are errors. This way typos such as `displayname` stand out.
- **IDs:** `id` consists of lower-case letters, digits and single hyphens (`station-beispiel-gmbh`) and occurs only once in the file, also across types. IDs are stable references between records: lists such as `skills`, `strengths`, `workSamples` and `evidence` name other records by their ID, so one record can be referenced from several places, for example a project as a work sample and as evidence for several strengths. IDs never appear on the site.
- **Texts:** not empty. Leading and trailing whitespace is removed.
- **Count:** exactly one `profile` record, any number of the other types.

### 3.1 `profile`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"profile"` | Record type |
| `id` | yes | ID | Unique ID |
| `name` | yes | Text | Full name. Stays internal |
| `displayName` | no | Single-line text, at most 80 characters, no control characters | Display name for the start page title. Public only when approved |
| `publish` | no | Object | Approvals for publication, each `true` or `false`: `displayName` for the start page title, one key per profile field (`targetRole`, `location`, `summary`, `availability`, `workMode`, `languages`) for the "Profil" view (section 9) and `chat` for the public chat (section 8). If missing, nothing is approved |
| `title` | yes | Text | Job title or heading of the profile. Stays internal |
| `targetRole` | no | Text | Target role of the job search, for example "Projektleitung Software". In the profile only with `publish.targetRole` |
| `location` | no | Text | Location. In the profile only with `publish.location` |
| `summary` | yes | Text | Short profile. In the profile only with `publish.summary` |
| `availability` | no | Text | Availability, for example "ab 01.03.2027". In the profile only with `publish.availability` |
| `workMode` | no | Text | Way of working, for example "Hybrid, Musterstadt". In the profile only with `publish.workMode` |
| `languages` | no | Text | Languages, for example "Deutsch, Englisch". In the profile only with `publish.languages` |
| `strengths` | no | List of IDs | Strengths for the profile in this order: skills from the same file, each only once |
| `workSamples` | no | List of IDs | Work samples for the profile in this order: projects from the same file, each only once |

### 3.2 `station`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"station"` | Record type |
| `id` | yes | ID | Unique ID. The image tool of the journey assigns AI images to the station by this ID ([Configuration.md](./Configuration.md), section 12); it never appears on the site |
| `kind` | no | `"school"`, `"study"`, `"apprenticeship"` or `"job"` | Kind of the station on the journey: school with its degree, studies, apprenticeship, work. It decides label, order and the pose of the AI image. Without a kind the station has no place on the journey and gets no image |
| `title` | yes | Text | Role or degree |
| `organization` | yes | Text | Employer, university or school |
| `location` | no | Text | Location |
| `from` | yes | Month `YYYY-MM` | Start |
| `to` | no | Month `YYYY-MM` | End, not before `from`. If missing, the station is ongoing |
| `description` | yes | Text | Tasks and results |
| `publish` | no | Object | Approvals, each `true` or `false`: `profile` for the "Profil" view, where an approved station can be named as evidence with its organisation and, with a `kind`, appears on the journey (section 9), and `chat` for the public chat (section 8). If missing, the record stays internal |

### 3.3 `skill`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"skill"` | Record type |
| `id` | yes | ID | Unique ID that projects and the profile refer to |
| `name` | yes | Text | Name of the skill; as a strength its title |
| `category` | no | Text | Group, for example "Programmierung". Stays internal |
| `summary` | no | Text | As a strength: what it stands for, for example "Sechs Personen, klare Ziele, wenig Meetings." |
| `evidence` | no | List of IDs | As a strength: projects or stations from the same file that demonstrate it, each only once, the most convincing first |
| `publish` | no | Object | Approvals, each `true` or `false`: `profile` for the "Profil" view (section 9) and `chat` for the public chat (section 8). If missing, the record stays internal |

### 3.4 `project`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"project"` | Record type |
| `id` | yes | ID | Unique ID |
| `title` | yes | Text | Name of the project |
| `summary` | yes | Text | Short description |
| `role` | no | Text | Your own role and responsibility |
| `year` | no | Integer from `1900` to `2100` | Year |
| `skills` | no | List of IDs | Skills from the same file, each present as a `skill` record |
| `contribution` | no | Text | As a work sample: what you contributed yourself |
| `result` | no | Text | As a work sample: what came of it |
| `sourceUrl` | no | `https` address, at most 2000 characters, without user name, password and whitespace | As a work sample: a publishable page about the project, for example a public repository or article |
| `publish` | no | Object | Approvals, each `true` or `false`: `profile` for the "Profil" view (section 9) and `chat` for the public chat (section 8). If missing, the record stays internal |

### 3.5 `faq`

| Field | Required | Type | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | yes | `"faq"` | Record type |
| `id` | yes | ID | Unique ID |
| `question` | yes | Text | Question |
| `answer` | yes | Text | Answer |
| `publish` | no | Object | Approval for the public chat: `chat` (`true` or `false`, section 8). If missing, the record stays internal |

## 4. Display name for the start page title

For the start page title the backend publishes only the name. From a valid file of your own this is the display name, and only if it is explicitly approved for publication with `publish.displayName`. `name` always stays internal. The only other public values are the contents approved for the "Profil" view (section 9).

| Case | Data | Start page title |
| :--- | :--- | :--- |
| A | `CV_FILE` not set or file missing (template) | "Hallo, ich bin Max Beispiel." with the fictional name in the gradient and the pill "Beispieldaten" next to the pill "Antworten nur aus freigegebenen Quellen" |
| B | Your own file with `displayName` and `"publish": {"displayName": true}` | "Hallo, ich bin <displayName>." with the name in the gradient, without the pill "Beispieldaten" |
| C | Your own file without `publish`, with `"publish": {}`, with `"publish": {"displayName": false}` or with approval but without `displayName` | the neutral title "Frag mich, was du wissen möchtest." without gradient and without a gap. The fictional name never appears, so that a real page does not show up with a sample name |
| – | Your own file invalid | nothing: the backend takes over no data and does not start, the build stops (section 6) |

`startPageName` in `server/startPage.ts` decides the case. The backend prints it at start; the build asks for it with `loadStartPageName`, which reads `CV_FILE` from the server configuration of the build process, and writes only the name into `dist/index.html`: into the title in both languages, into the document title and description, and into the attributes `data-start-name` and `data-display-name` of the root element, from which the browser reads it back. The name is therefore already in the delivered HTML, and the title does not change while loading. If the person provides a portrait for the start page, the approved display name also forms its alternative text ("Porträt von <Name> mit offenen Händen"); in cases A and C the alternative text stays empty ([DESIGN.md](../DESIGN.md), section 4, portrait). The CV file itself stays on the server and never reaches the build. Without `CV_FILE` the build does not read the template at all; the fictional name is fixed in `EXAMPLE_DISPLAY_NAME` (`server/startPage.ts`) and in `EXAMPLE_NAME` (`src/demoData.ts`), and tests compare both with the template. The development server (`bun run dev`) reads no server configuration and always shows case A.

Only in case A does the "Profil" view show the fictional sample profile from `src/profile.ts` under the sample name, marked with the pill "Beispieldaten" and a short profile that starts with "Fiktives Profil:". In cases B and C the profile shows the approved name, or the heading "Profil" without one, and only the content of your file approved for the profile (section 9); whatever is not approved is omitted without a gap ([DESIGN.md](../DESIGN.md), section 12). The journey "Von der Schule bis heute" shows the stations of your file that have a `kind` and are approved for the profile; without such stations it is omitted. The other sample data of the site (demo answers, areas, CV) stays marked as such in all three cases.

## 5. Example to adapt

A small file of your own with fictional values. The display name, the target role and the short profile are approved, the full name and the location are not. For the profile the skill is approved as a strength and the project as a work sample and as its evidence. The station, the project and the FAQ entry are approved for the public chat (section 8), the profile and the skill are not:

```jsonl
{"type":"profile","id":"profil","name":"Kim Muster","displayName":"Kim M.","publish":{"displayName":true,"targetRole":true,"summary":true},"title":"Projektleitung","targetRole":"Projektleitung Software","location":"Musterstadt","summary":"Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten.","strengths":["planung"],"workSamples":["umzug-rechenzentrum"]}
{"type":"station","id":"station-musterwerk","kind":"job","title":"Projektleitung","organization":"Musterwerk AG","from":"2020-02","description":"Fiktiv: Leitung eines Teams von acht Personen.","publish":{"chat":true}}
{"type":"skill","id":"planung","name":"Projektplanung","category":"Methoden","summary":"Fiktiv: große Vorhaben in kleine, prüfbare Schritte zerlegen.","evidence":["umzug-rechenzentrum"],"publish":{"profile":true}}
{"type":"project","id":"umzug-rechenzentrum","title":"Umzug des Rechenzentrums","summary":"Fiktiv: Umzug ohne Ausfallzeit geplant und begleitet.","role":"Projektleitung","year":2023,"skills":["planung"],"contribution":"Fiktiv: Plan, Team und Probeläufe aufgestellt.","result":"Fiktiv: keine Minute Ausfall.","publish":{"chat":true,"profile":true}}
{"type":"faq","id":"faq-teamgroesse","question":"Wie groß waren deine Teams?","answer":"Fiktiv: zwischen drei und zwölf Personen.","publish":{"chat":true}}
```

The sample values are German like the site. At start the backend then reports (backend messages are German):

```text
Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 1 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim M.“.
```

With `"publish": {"displayName": false}` the line instead ends with `Titel der Startseite: neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist.` A build with this file prints the same title message after `Vorrendern:`, followed by `Vorrendern: Profil: freigegeben: Zielrolle, Kurzprofil, 1 Stärke, 1 Arbeitsprobe.` The profile then shows the target role, the short profile, the strength "Projektplanung" with "Beleg: Umzug des Rechenzentrums →" and the work sample with role, contribution and result; evidence and work sample offer a prepared question because the project is approved for the chat.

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

Further messages are for example `Zeile 2, Feld „to“: liegt vor dem Monat in „from“.`, `Zeile 2, Feld „kind“: muss eine dieser Arten sein: school, study, apprenticeship, job.`, `Zeile 7, Feld „id“: kommt schon in Zeile 3 vor.`, `Zeile 9, Feld „skills[1]“: verweist auf keine Fähigkeit in dieser Datei.`, `Zeile 1, Feld „workSamples[0]“: verweist auf kein Projekt in dieser Datei.`, `Zeile 4, Feld „evidence[1]“: verweist auf kein Projekt und keine Station in dieser Datei.`, `Zeile 1, Feld „strengths[2]“: kommt in dieser Liste schon vor.`, `Zeile 6, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein.` and `Datei: enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben.` The backend checks cross-references such as references to skills, strengths, work samples and evidence only once all lines are valid, so that no follow-up errors arise. Files without the fields for the profile and without `kind` stay valid; a project may still name a skill twice.

## 7. Protection of your own data

- **Git:** Your own file lives outside the working tree. Git ignores a copy under `data/` and any other JSONL file in the working tree (`/data/`, `*.jsonl`). Only the template is versioned.
- **Static build and deployment:** `bun build` bundles only what `index.html` includes. Neither `server/` nor `data/` nor the file from `CV_FILE` reach `dist/`. Pre-rendering reads the file from `CV_FILE` on the build machine and writes only the approved display name (section 4) and the content approved for the profile (section 9) into `dist/index.html`, never record IDs or unapproved fields. Stations of the journey carry neutral IDs (`station-1`, `station-2`, …); with `TIMELINE_DIR` the build copies only the AI images approved for them, under names with a content hash ([Configuration.md](./Configuration.md), section 12). `.vercelignore` excludes `data/` and all JSONL files from uploads, including the template, which the build does not need without `CV_FILE`.
- **Logs:** The backend output names the origin, the number of records per type and the name for the start page title, so from a file of your own at most the approved display name. The build prints the title message and which profile fields and how many strengths and work samples are approved, without their values. Paths and values of other fields appear neither in messages nor in errors.
- **Production:** On a host, the file lives in `published/` of the production data store (mode `700`, outside every repository, release and web root). The release tool builds from a checked copy, never writes into the data store and stops without a valid file instead of delivering sample data; private originals such as source documents belong in `private/` next to it ([Configuration.md](./Configuration.md), section 13).
- **CI:** The tests use only fictional files in temporary directories outside the working tree. No job uploads artefacts ([Configuration.md](./Configuration.md), section 7).
- **Container:** The backend container sees only `./server` and the directory from `CV_DIR`, both read-only.
- **Chat benchmark:** Your own facts file with the approved facts and expectations for the local chat benchmark and its reports live in the benchmark folder outside the working tree (`CHAT_BENCHMARK_DIR`). A birth date in it is used for deriving the age only with `approvedForAge: true` and counts as a disclosure in any answer or card unless it is marked `published` ([Tests.md](./Tests.md), section 5.8).
- **Qdrant and index data:** The Qdrant data store and snapshots live in Docker volumes. The texts and embeddings of entries approved for the chat exist only there; the RAG import writes no embedding files. Future index or embedding files belong in `data/` or outside the working tree; `embeddings/`, `*.npy` and `*.faiss` are ignored in addition ([Configuration.md](./Configuration.md), section 10.4).

The related tests are described in [Tests.md](./Tests.md), section 5.2.

## 8. Approval for the public chat (RAG import)

The RAG import ([Configuration.md](./Configuration.md), section 11) reads every `*.jsonl` file in its data directory (`RAG_DATA_DIR`, by default `~/.local/share/its-me/data`, outside the working tree). Each file follows the format of sections 3.1 to 3.5 and is validated the same way; a single invalid file stops preview and apply without changing anything.

- **Only approved records:** A record is embedded and stored in Qdrant only with `"publish": {"chat": true}`. Without `publish`, with `"publish": {}` or with `"chat": false` it stays internal. The approval for the chat approves neither the display name for the start page nor anything for the profile (section 9), and the other way round.
- **Text per record:** The import stores one text per approved record, built only from fields of that record: the profile with title, location and summary, and with its display name only if `publish.displayName` is also `true`, never with `name`; a station with title, organisation, location, period and description; a skill with name and category; a project with title, role, year, summary and the names of the skills it refers to that are approved for the chat themselves; an FAQ entry with question and answer. The fields for the profile (target role, availability, way of working and languages of the profile, summary and evidence of a skill, contribution, result and source address of a project) are not part of these texts yet.
- **Source reference:** Every entry carries the path of the file in the data directory, the record ID and the type, so that the chat API can build the source card of an answer from the approved record ([Configuration.md](./Configuration.md), section 14.3).
- **Changes:** Changing an approved record updates its entry with the next approved plan; withdrawing the approval (`"chat": false`) or deleting the record removes it. Renaming the file or the record ID replaces the entry with a new one.
- **Effect on the chat at once:** The chat API reads the current files of the data directory for every question and uses a hit only while its record is still approved for the chat with an unchanged text. A withdrawn approval, a deleted record or a changed text therefore stops counting in the chat immediately, even before the next import removes or updates the entry in Qdrant. An invalid file makes the chat API answer with an error instead of an unchecked answer.
- **FAQ entries for direct answers:** An FAQ entry that matches a question clearly is answered with its approved answer text, without an answer model, if the question is in the language of the sources (`CHAT_SOURCE_LANGUAGE`). Important questions, such as the year of the school degree, are therefore best approved as FAQ entries as well.
- **Template:** The fictional template approves nothing for the chat. The import never reads it on its own, and even a copy in the data directory adds no entry.

Example of an approved FAQ entry:

```jsonl
{"type":"faq","id":"faq-arbeitsweise","question":"Wie arbeitest du am liebsten?","answer":"Fiktiv: in kleinen, geprüften Schritten.","publish":{"chat":true}}
```

Errors are reported with the technical source ID (`q-` and twelve hex digits), line and field, without the file name and without values, for example `Quelle q-bb183bbc58ee, Zeile 3, Feld „publish.chat“: muss true oder false sein.`

## 9. Approval for the profile

The "Profil" view is the entry for job applications: it shows for which role the person applies and which strengths and work samples demonstrate it ([DESIGN.md](../DESIGN.md), section 12). The first version has one target role. From a file of your own it shows only fields and records explicitly approved for the profile; this approval is independent of the approval for the public chat (section 8).

| In the profile | Record and field | Approval |
| :--- | :--- | :--- |
| Heading | `profile.displayName` | `publish.displayName` of the profile (section 4) |
| Target role under the name and fact "Zielrolle" | `profile.targetRole` | `publish.targetRole` of the profile |
| Location next to the target role | `profile.location` | `publish.location` of the profile |
| Short profile | `profile.summary` | `publish.summary` of the profile |
| Facts "Verfügbar", "Arbeitsweise", "Sprachen" | `profile.availability`, `profile.workMode`, `profile.languages` | `publish.availability`, `publish.workMode`, `publish.languages` of the profile, each on its own |
| Strengths, up to three | the skills from `profile.strengths` in this order: title from `name`, text from `summary` | `publish.profile` of the skill |
| Evidence of a strength ("Beleg: …") | the first record from `evidence` of the skill that is approved itself: the `title` of a project or the `organization` of a station | `publish.profile` of the project or station |
| Work samples, up to two | the projects from `profile.workSamples` in this order: row with `title`, `summary` and `year`, details with `role` ("Meine Rolle"), `contribution` ("Mein Beitrag"), `result` ("Ergebnis") and `sourceUrl` ("Quelle: <host>") | `publish.profile` of the project |
| Prepared chat question at evidence or work sample | – | additionally `publish.chat` of the project or station |
| Stations of the journey "Von der Schule bis heute", in the order of their start | every `station` with a `kind`: label from `kind`, heading from `title`, place from `organization` and `location`, years from `from` and `to`, short text from `description`, skills from the names of the skills approved for the profile that name the station in `evidence` | `publish.profile` of the station |
| "Frag mich dazu" at a station | – | additionally `publish.chat` of the station |
| AI image of a station with the label "KI-Bild" | the variant of the image tool approved for this station ID ([Configuration.md](./Configuration.md), section 12) | approval of the single variant in the image tool, and the build runs with `TIMELINE_DIR` |

- **Only explicit approvals:** Only `true` approves. A field or record without approval, a missing optional field and a reference to an unapproved record are omitted without an empty block; the next approved entry of the list moves up. `name`, `title`, `category`, `description`, FAQ entries, IDs and line numbers never appear in the profile.
- **Relations by ID:** The profile chooses strengths and work samples by ID, and a skill names its evidence by ID. One project can be a work sample and demonstrate several strengths at the same time; a station can demonstrate a strength without being a work sample. A later version can assign strengths and work samples to further target roles in the same way.
- **Chat entry:** Evidence and work samples offer a prepared, editable question only if the record they come from is also approved for the chat with `publish.chat`. Without this approval the evidence stays text and the work sample offers no question. The question is put into the input field and never sent automatically.
- **Public data:** The build writes the approved content as JSON into the attribute `data-profile` of the root element of `dist/index.html` and into the pre-rendered markup of both languages; the browser reads it back with `readProfile` (`src/profile.ts`). It contains nothing else: stations carry a neutral ID instead of their record ID, and an image only as the address of an approved copy in the build (`./journey-<hash>.png`). The texts appear as written in the file, in both languages of the site.
- **Template:** The template `server/examples/cv.example.jsonl` shows the whole relationship with fictional values: target role and short profile, three strengths with summary and evidence, one project as evidence for two strengths, a station as evidence, two work samples with role, contribution and result, one of them with a source address on the reserved domain `example.org`, and two stations with their `kind` for the journey. It approves nothing, neither for the profile nor for the chat, so a copy publishes nothing until you approve it yourself.

`publicProfile` in `server/profilePage.ts` derives the public profile from the validated records, `journeyStations` the stations of the journey together with their record IDs, which stay on the build machine; `loadStartPage` in `server/startPage.ts` provides the profile to the build together with the name and the approved AI images of the stations (`approvedJourneyImages` in `server/timelineBuild.ts`).
