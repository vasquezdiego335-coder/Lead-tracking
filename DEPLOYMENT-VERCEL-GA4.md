# Deployment: Vercel Frontend & GA4

---

## 5. Vercel Frontend Deployment

Two paths: **A** = deploy standalone `frontend/`. **B** = embed into your existing site.

### 5.1A Deploy the frontend folder
1. [vercel.com](https://vercel.com) → **Add New → Project** → import your repo.
2. **Root Directory:** `lead-system/frontend` · **Framework Preset:** **Other** (static).
3. **Deploy.** Your logo serves at `https://YOUR-SITE.vercel.app/logo-email.png`.

### 5.1B Embed into your real website
Copy these 4 files into your site's public/static folder:
- `frontend/config.js`
- `frontend/analytics.js`
- `frontend/popup.css`
- `frontend/popup.js`
- `frontend/logo-email.png` (optional — or host on Vercel)

Add to every page, **in this order**, before `</body>`:
```html
<link rel="stylesheet" href="/popup.css" />
<script src="/config.js"></script>
<script src="/analytics.js"></script>
<script src="/popup.js"></script>
```

### 5.2 Configure the frontend
Edit `frontend/config.js`:
```js
API_URL: 'https://YOUR-BACKEND.up.railway.app/api/leads',
GA4_ID:  'G-XXXXXXX',
BRAND: {
  primary: '#0D1A2D',
  action:  '#FF6A00',
  accent:  '#D4A24C',
  success: '#0D1A2D',
}
```

Then set **`ALLOWED_ORIGINS`** on Railway to your Vercel domain(s) so the browser POST is allowed (CORS). Redeploy the backend.

### 5.3 Test the popup
Open the site → popup appears immediately.
- Click **X** → closes.
- Enter bad email → inline error.
- Enter good email → success message + new row in `leads`.
- Reload won't re-show it. Clear `moveit_lead_*` in DevTools → Application → Local Storage to test again.

### 5.4 Test UTM capture
Visit:
```
https://YOUR-SITE.vercel.app/?utm_source=facebook&utm_medium=cpc&utm_campaign=summer&utm_content=v1
```
Submit, then:
```sql
SELECT email, utm_source, utm_medium, utm_campaign, utm_content
FROM leads ORDER BY id DESC LIMIT 1;   -- expect facebook/cpc/summer/v1
```

### 5.5 GA4 events
See §6.4.

---

## 6. GA4 Setup

### 6.1 Create a GA4 property
[analytics.google.com](https://analytics.google.com) → **Admin → Create Property** → **Web** data stream → your site URL.

### 6.2 Get the Measurement ID
**Admin → Data Streams → (your web stream) → Measurement ID** = `G-XXXXXXX`.

### 6.3 Add GA4 to the site
Put the ID in `frontend/config.js` → `GA4_ID`. `analytics.js` loads gtag automatically.

### 6.4 Verify events
Open **GA4 → DebugView** (or **Realtime**), then use the site. These should fire:

| Event | Trigger |
|---|---|
| `popup_open` | popup shows |
| `email_submit` | successful submit |
| `popup_close` | X / backdrop / ESC |
| `book_move_click` | `data-ga-event="book_move_click"` |
| `call_text_click` | `data-ga-event="call_text_click"` |
| `pricing_page_view` | page with `<body data-page="pricing">` |
| `reviews_click` | `data-ga-event="reviews_click"` |

**Tag your real buttons** (examples):
```html
<a href="/book" data-ga-event="book_move_click">Book Your Move</a>
<a href="tel:+15551234567" data-ga-event="call_text_click">Call / Text</a>
<div id="reviews" data-ga-event="reviews_click"> ... </div>
<body data-page="pricing"> <!-- on pricing page --> </body>
```
