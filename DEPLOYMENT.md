# Deploy FarmFresh Connect (Real-time, Production)

This app connects farmers and consumers directly—no middleman. Deploy for real-time access.

## 1. Supabase (Backend)

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run in order:
   - `supabase/FULL_DATABASE_SETUP.sql` (tables, RLS, triggers)
   - All migrations in `supabase/migrations/` (or run `supabase db push` if using CLI)
   - `supabase/RUN_IN_SUPABASE_SQL_EDITOR.sql` (policies, optional realtime)
3. Optional realtime (live product/order updates): uncomment and run the `ALTER PUBLICATION supabase_realtime ADD TABLE ...` lines in `RUN_IN_SUPABASE_SQL_EDITOR.sql`.
4. In **Settings → API**: copy **Project URL** and **anon public** key.

## 2. Environment

Create `.env` (or set in your host’s dashboard):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_anon_key
```

Never commit `.env`. Use your host’s “Environment variables” for production.

## 3. Deploy Frontend

### Vercel

- Push to GitHub and import the repo in Vercel.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel → Settings → Environment Variables.
- Build command: `npm run build`. Output: `dist`. Root: project root.
- `vercel.json` is set so all routes serve `index.html` (SPA).

### Netlify

- Build command: `npm run build`
- Publish directory: `dist`
- Add environment variables as above.
- Add `netlify.toml` with:

```toml
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

### Other (static)

- Run `npm run build`, then upload the `dist` folder to any static host (e.g. GitHub Pages, Cloudflare Pages).
- Configure SPA fallback: all paths → `index.html`.
- Set the same env vars in the host’s UI.

## 4. Post-deploy

- **Supabase → Authentication → URL Configuration**: set Site URL to your live URL and add it to Redirect URLs.
- Test: login, add to cart, checkout, “Use my location” on Farmers Near Me, and that product list/orders update when data changes (if realtime is enabled).

## Features (real-time and Amazon-style)

- **Location**: Navbar “Deliver to” + city selector; Farmers Near Me “Use my location” (geolocation + distance).
- **Cart & checkout**: Add to cart, cart page, checkout with delivery address (address, city, state, pincode).
- **Orders**: Consumer dashboard shows real orders with live status; farmers see orders for their products.
- **Real-time**: Products list and consumer orders refresh when Supabase data changes (if realtime publication is enabled).
