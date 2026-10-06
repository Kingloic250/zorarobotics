# Zora Robotics website

- `frontend/` – Vite + React static site, hosted on Hostinger (Apache).
- `contact-api/` – Vercel serverless function that sends contact form emails via Resend.

## Deploy the contact API (Vercel)

1. In Vercel, import this repository as a new project.
2. Set **Root Directory** to `contact-api`. Leave the framework preset as "Other"; no build command is needed.
3. Add these environment variables (Project → Settings → Environment Variables):
   - `RESEND_API_KEY` – API key from resend.com
   - `RESEND_FROM` – sender address on a domain verified in Resend, e.g. `Zora Robotics <contact@zoraroboticsltd.com>`
   - `RESEND_TO` – inbox that receives submissions (comma-separate multiple addresses)
4. Deploy. The endpoint will be `https://<your-project>.vercel.app/api/contact`.

CORS is limited to `https://zoraroboticsltd.com` and `http://localhost:3000`. Add more origins in `ALLOWED_ORIGINS` in `contact-api/api/contact.ts` if needed (e.g. `https://www.zoraroboticsltd.com`).

## Build and upload the frontend (Hostinger)

1. Create `frontend/.env` (see `frontend/.env.example`):
   ```
   VITE_CONTACT_API_URL=https://<your-project>.vercel.app/api/contact
   ```
   The value is baked in at build time, so rebuild whenever it changes.
2. Build from the repo root:
   ```bash
   npm run build
   ```
   The output goes to `dist/` at the repo root (not `frontend/dist`).
3. In Hostinger's File Manager (or via FTP), upload the **contents** of `dist/` into `public_html/` – not the `dist` folder itself.
4. Make sure the hidden `.htaccess` file is uploaded too. It handles react-router fallback, caching and compression. In File Manager, enable "Show hidden files"; in FTP clients, enable showing dotfiles.
