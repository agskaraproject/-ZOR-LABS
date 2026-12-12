# ∅ZOR AI Project Assistant — backend setup

This is a starter backend for the static GitHub Pages website. GitHub Pages cannot execute server-side code, so deploy this Worker separately (Cloudflare Workers + D1).

## Current scope

- Accepts project orders at `POST /api/orders`.
- Validates required fields and stores orders in D1.
- Uses the OpenAI API to draft a non-binding acknowledgement and brief summary.
- Sends email through Resend.
- Sends WhatsApp messages through Meta WhatsApp Cloud API only when the relevant credentials and explicit customer opt-in are configured.
- Provides a protected `GET /api/admin/orders` endpoint for a future dashboard.

This is an intake/triage foundation, **not yet an autonomous production-and-delivery system**. It does not create client deliverables, deploy customer projects, issue binding quotations, or send files. Those require additional scoped workflows, testing, and safeguards.

## Create Cloudflare resources

1. Create a Cloudflare Worker and bind a D1 database as `DB`.
2. Run `schema.sql` against the D1 database.
3. Deploy `worker.js` as the Worker entry point.
4. Add secrets/variables listed below in the Worker settings.
5. Set the website's API endpoint to the deployed Worker URL.

## Worker bindings and secrets

| Name | Type | Purpose |
|---|---|---|
| `DB` | D1 binding | Order storage |
| `OPENAI_API_KEY` | Secret | AI brief analysis |
| `OPENAI_MODEL` | Variable | Optional model override |
| `RESEND_API_KEY` | Secret | Email sending |
| `FROM_EMAIL` | Variable | Verified sender address |
| `STUDIO_EMAIL` | Variable | Defaults to agskaraproject@gmail.com |
| `WHATSAPP_TOKEN` | Secret | Meta Cloud API token |
| `WHATSAPP_PHONE_NUMBER_ID` | Variable | Meta sender number ID |
| `META_GRAPH_VERSION` | Variable | Current supported Graph API version |
| `STUDIO_WHATSAPP` | Variable | Studio number in international digits |
| `ADMIN_TOKEN` | Secret | Protects admin order listing |
| `ALLOWED_ORIGIN` | Variable | Exact GitHub Pages origin |

Never put API keys, tokens, or admin credentials in website JavaScript, HTML, GitHub Pages, or public repository files.

## Customer channels

- Email is sent by Resend from a domain/sender that has been verified with the email provider. The studio inbox can remain agskaraproject@gmail.com.
- WhatsApp requires Meta WhatsApp Business Platform setup, an approved/active sender, and policy-compliant messaging. Customers must explicitly opt in before the studio sends them WhatsApp messages.
- A customer-facing dashboard needs a separate secure sign-in or one-time access-token flow; it is not exposed by this initial backend.

## Production safety

The AI acknowledgement must not promise price, schedule, contract acceptance, or project completion. Human review is required before quotations, external commitments, publishing, or handing over client work. Do not collect passwords, API keys, payment details, or unnecessary sensitive data in project briefs.

## Connect the website

After the Worker is deployed, set `window.OZOR_API_BASE` in a small configuration script loaded before `order.js`, using the Worker base URL. Then update the form script to POST JSON to `/api/orders`. Keep the mailto fallback until the live endpoint has been tested end-to-end.
