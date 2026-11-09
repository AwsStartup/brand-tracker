# BrandTracker analytics configuration v1

## Runtime contract

Admin configures OpenAI or Gemini extraction and embedding, TypeSafe triage, context character limit, output token budget, timeout and triage confidence. The application keeps the existing fixed provider endpoints and validation bounds. Validation checks format, readiness and storage size locally. Provider connectivity is established by an actual analysis request.

Each HTTP request or worker dependency-injection scope captures the currently published provider revision on first use. All three AI interfaces and retrieval services share that scope's options. An active scope finishes using its captured settings. The next scope reads the latest SQL pointer. The snapshot factory performs one synchronous SQL read because dependency-injection factories are synchronous. HTTP connections remain pooled in an application-lifetime transport. Query-vector caching is bounded within a scope, so cross-request cache hits can decrease.

Published model identities include the configuration revision. This causes research reuse and embedding spaces to follow the effective configuration. A rollback creates a new revision identity. Existing embeddings remain associated with their original space.

## Admin commands

GET `/api/admin/system-config` includes the `providers` group. Secret field values are booleans describing whether a key is configured. History contains revision metadata only.

POST `/api/admin/intelligence-config/{action}` supports `validate`, `draft`, `publish` and `rollback`. Existing authenticated Admin and antiforgery checks apply. Every command also verifies the active Admin in SQL. Publish, draft and rollback use a transaction-scoped lock, compare the expected published revision, and append an immutable revision and audit entry. Conflicts return409.

Validate, draft and publish accept `expectedRevision` and `values`. Values require the exact fields below.

| Fields | Accepted values |
|---|---|
| enabled, jevEnabled | Boolean |
| extractionProvider, embeddingProvider | OpenAI or Gemini |
| extractionModel, embeddingModel | Existing model identifier validation, up to160 characters |
| jevModel | Existing TypeSafe model validation,1–80 characters |
| maxContextChars | Integer2000–24000 |
| maxOutputTokens | Integer500–8000 |
| timeoutSeconds | Integer5–180 |
| jevMinConfidence | Finite number0–1 |
| extractionApiKeyMode, embeddingApiKeyMode, jevApiKeyMode | keep, replace or clear |
| extractionApiKey, embeddingApiKey, jevApiKey | Empty for keep/clear, printable ASCII1–256 characters for replace |

Changing provider requires replacing or clearing its credential. An enabled analysis configuration requires a complete extraction configuration and, when enabled, a complete TypeSafe configuration. External embeddings require both model and key.

Rollback accepts `expectedRevision` and `targetRevision`, targeting an earlier published provider revision. Action receipts return revision/state/hash/restoredFrom only. Drafts are saved in history while the editor continues to display published settings when reloaded. A saved draft is not automatically activated.

## Secret storage

The complete provider options document is protected by ASP.NET Data Protection with purpose `BrandTracker.IntelligenceConfiguration.v1`. Only the ciphertext envelope enters `SystemConfigRevisions.ValuesJson`, within its existing4000-character bound. Hashes cover randomized ciphertext. Audit entries contain revision and hash. Read APIs never return plaintext keys or ciphertext.

The deployment's persisted Data Protection key directory must be retained with the database for restore. A missing or incompatible protection key returns a service-unavailable result. Runtime does not silently substitute startup credentials for an unreadable published configuration. Startup settings are the fallback only when no provider revision has been published.

Password input buffers live only in the active settings component. Changing group, leaving the route or changing actor clears them. Successful draft/publish/rollback clears the entered password. Provider command failures use a generic frontend message to prevent reflection of a submitted key.

## Configuration domains and next batches

| Domain | Current control | Next implementation and acceptance |
|---|---|---|
| AI APIs and generation budgets | This release, Admin revisioned config | Add adapters only with provider-specific contract and fake transport tests |
| Evidence review | Admin limits, snapshot lifetime and parent depth | Add versioned selection policies with preview and trace fingerprint |
| Comment quality layers | Fixed Vietnamese heuristic features and diversity selection | Editable weights, labelled replay set, before/after comparison, algorithm version and quality report fingerprint |
| Local semantic models | Startup endpoint/token/max documents/timeout and index policy | Health probe, model identity, index compatibility, rebuild status, revision rollback |
| Graph | Admin node limit, dimension, motion and particles | Inspector tabs and user-scoped saved lab preferences |
| Collection | Admin rate/cooldown/recovery policies, source startup config | Source capability editor, session lifecycle and per-source policy with admission/quota tests |
| Brand matching | Brand identity and aliases per owner | Rule preview on pilot AWS, FPT Software and FPT University, ambiguity evaluation |
| Website presentation | Existing BrandTracker assets and copy | Versioned public-safe presentation document, asset constraints and preview/publish |
| Products and billing | Existing Admin plans/orders/payment operations | Catalogue links, published plan/version semantics and configured-cost reconciliation |
| Delivery | Existing notification page, startup SMTP | Encrypted delivery credentials, transport validation and queued-message policy |
| Infrastructure | Deployment configuration | Show effective capability/status, preserve controlled deployment lifecycle for database, key store and network changes |

Each next batch must connect an Admin setting to a real runtime consumer, define effective timing, audit changes and test rollback. Machine-learning controls must report the actual model and evaluation status. Existing heuristic scores remain labelled as selection hints.

## UI direction

Settings use persistent group navigation and separate parameters/history tabs. Publish and rollback open a focused review dialog. Remaining conversation, graph and Admin disclosures are to be replaced with context drawers, tab panels or focused dialogs, preserving keyboard access and source context.
