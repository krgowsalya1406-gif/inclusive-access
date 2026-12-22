# Inclusive Access API

All endpoints are under `/api`, send and receive JSON, and are rate limited. "Auth" means `Authorization: Bearer <token>` from `POST /auth/login` or `/auth/register`. "Admin" means the signed-in email is listed in the `ADMIN_EMAILS` environment variable; this is checked on the server for every request. Roles (below) never grant admin rights.

Errors look like `{ "error": "Readable message" }` with a suitable status code (400 invalid, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many requests).

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Public. `status` (`ok` or `degraded`), `database`, `ai` (`configured` or `not configured`), `uptimeSeconds`. 503 when the database cannot be reached. Contains no secrets. |

## Accounts
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | | `name`, `email`, `password` (8+ chars), optional `role`: `general`, `student`, `educator`, `job_seeker`. Unknown roles (including "administrator") become `general`. |
| POST | `/auth/login` | | |
| GET | `/auth/me` | Auth | Includes `role` and `isAdmin`. |
| PUT | `/auth/profile` | Auth | `name`, optional `role`. |
| PUT | `/auth/preferences` | Auth | Accessibility preferences, every value validated. |
| PUT | `/auth/password` | Auth | Also signs out other sessions. |
| POST | `/auth/forgot`, `/auth/reset` | | Only when an e-mail provider (`SMTP_*`) is configured. |
| GET | `/auth/export` | Auth | Everything stored about you (resume file contents are not included). |
| DELETE | `/auth/me` | Auth | Needs `password`. Removes the account, progress, tracker, profile, resume, notifications and materials you uploaded. |

## Notifications (Auth)
`GET /notifications?page=1&unread=1` (20 per page, includes `unread` count) · `POST /notifications/:id/read` · `POST /notifications/read-all` · `DELETE /notifications/:id`. You can only touch your own.

## Education Hub
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/learning?q=&category=&view=&page=` | optional | Public list. `category`: `courses`, `scholarships`, `accessible-books`, `skills`, `notes`, `other`. `view` (`bookmarked`, `learning`, `done`) needs login. |
| GET | `/learning/summary` | Auth | Your bookmark and progress counts, and whether you may upload. |
| POST | `/learning` | Educator or admin | `title`, `description`, `category`, `simple_text`, `url`, or `file` (base64) with `file_name`. PDF, .docx, PNG, JPEG or text, 1.5 MB max, checked by real file signature. |
| DELETE | `/learning/:id` | Owner or admin | Starting entries can only be removed by an admin. |
| GET | `/learning/:id/file` | | Sent as a download with `nosniff` and a sandbox policy. |
| PUT | `/learning/:id/progress` | Auth | `bookmarked` (boolean) and/or `status` (`todo`, `learning`, `done`). |

## Employment Hub
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/jobs?q=&location=&category=&remote=1&page=` | | Active listings added by administrators, plus official job portals. There are no scraped or invented vacancies. |
| GET | `/jobs/admin/list` | Admin | All listings. |
| POST | `/jobs/admin` | Admin | Needs `title`, `employer`, an official `apply_url`, and `source_name` (where it was verified). |
| PATCH | `/jobs/admin/:id` | Admin | `active` (boolean) or `verify: true` (sets today's date). |
| DELETE | `/jobs/admin/:id` | Admin | |
| GET/POST | `/jobs/tracker` | Auth | Your own application notes. POST with `job_id`, or `title`, `employer`, `status`, `notes`. Nothing is sent to employers. |
| PUT/DELETE | `/jobs/tracker/:id` | Auth | Status: `saved`, `applied`, `interview`, `offer`, `rejected`, `withdrawn`. |
| GET/PUT | `/jobs/profile` | Auth | `headline`, `skills`, `categories`, `work_needs`. |
| PUT/GET/DELETE | `/jobs/profile/resume` | Auth | PDF or .docx, 1.5 MB. Only the owner can download it (`Cache-Control: private, no-store`). |

## Emergency Centre (Auth)
All routes need a login and only ever touch the caller's own rows.

| Method and path | What it does |
|---|---|
| `GET /api/emergency` | contacts, personal messages, the latest 50 activity entries and the limits |
| `POST /api/emergency/contacts` | add a contact `{name, phone, relationship}` (max 20; the first becomes primary) |
| `PUT /api/emergency/contacts/:id` | edit a contact |
| `POST /api/emergency/contacts/:id/primary` | make this the primary contact |
| `DELETE /api/emergency/contacts/:id` | delete (another contact becomes primary if needed) |
| `POST /api/emergency/messages`, `PUT/DELETE /api/emergency/messages/:id` | personal messages `{text_en, text_ta?}` (max 30) |
| `POST /api/emergency/activity` | record that a messaging app was opened `{message, method: sms/whatsapp/share/copy, contact_id?, with_location?, status?}` |
| `DELETE /api/emergency/activity` | clear the history |
| `POST /api/emergency/import` | one-time move of the older on-device lists into the account |

Activity status is `opened`, `shared` or `cancelled`. There is no "delivered" status: the site opens the person's own SMS, WhatsApp or share menu and cannot see whether anything was sent. Coordinates are never stored, only whether a location link was included.

## Other modules
`/schemes` (government schemes, public), `/resources` and `/saved` (directory), `/ai/*` (assistant, form guardian, translate, steps; needs `GEMINI_API_KEY`), `/vision/*` (image description), `/checker` (accessibility checker), `/cards` (communication cards), `/barriers` (barrier reports), `/activity`, `/feedback`, `/admin/*`. See the route files in `src/routes/` for the exact fields.
