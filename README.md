# 💊 Pharmacy Tracker

A web app for tracking pending medication approvals and pharmacist transactions. Built with React, Tailwind CSS, Netlify Functions, and Supabase.

## Setup

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a free project
2. Go to **SQL Editor** and paste the contents of `supabase-schema.sql` — run it
3. Go to **Storage** and create a new bucket called `attachments` (private)
4. Go to **Settings → API** and copy:
   - `Project URL` → put in `.env` as `SUPABASE_URL`
   - `service_role` key (under "Project API keys") → put in `.env` as `SUPABASE_SERVICE_ROLE_KEY`

### 2. Local Development

```bash
npm install
# Install Netlify CLI globally
npm install -g netlify-cli

# Update .env with your Supabase credentials
# Then run:
netlify dev
```

The app will be available at `http://localhost:8888`.

### 3. Deploy to Netlify

1. Push this repo to GitHub
2. Go to [netlify.com](https://netlify.com) and create a new site from the repo
3. In the Netlify dashboard, go to **Site Settings → Environment Variables** and add:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_PASSWORD_HASH`
   - `USER_PASSWORD_HASH`
   - `JWT_SECRET`

The build command and publish directory are already configured in `netlify.toml`.

## Login Credentials

| Role | Password |
|------|----------|
| Normal User | `Pharmacy@123` |
| Admin | `Welcome@123` |

## Features

- **4 Tabs**: Pending Claims, Resolved, Not Actioned (48hr alert), Transactions
- **Dashboard**: Live counters for pending, not actioned, resolved today, transactions today
- **Status Append Log**: Each claim shows a running log of updates with name + timestamp
- **URN History Modal**: Click any URN to see full combined timeline (claims + transactions)
- **File Attachments**: Upload, preview (images/PDFs), and download files per claim
- **Global URN Search**: Search across all tabs instantly
- **Bulk Actions**: Select multiple Not Actioned items for bulk update or resolve
- **Quick-Status Presets**: Common status phrases (admin-manageable)
- **Excel Export**: Date-ranged export from any tab (runs in-browser)
- **Admin Audit Log**: Complete activity log with preset management
- **Mobile Responsive**: Works on phone, tablet, and desktop
- **Role-Based Access**: Admin can edit/delete; users can create and un-resolve
