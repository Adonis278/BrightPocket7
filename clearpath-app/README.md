## BrightPocket – MVP

BrightPocket helps community members understand where their money goes, set supportive goals, and receive human-feeling nudges powered by AI insights. This MVP follows the product spec in `designDoc.txt`.

### Tech stack

- **Next.js 14** (App Router, TypeScript)
- **Tailwind CSS** (utility-first styling)
- **Firebase** (Auth + Firestore + Storage ready)
- **Lucide Icons**, lightweight custom UI components

### Features implemented

- Marketing landing page with hero, value props, community story, and how-it-works steps.
- Auth flows (email/password + Google) with supportive copy and Firebase hooks.
- Multi-step onboarding questionnaire that stores preferences in Firestore.
- Secure “Connect accounts” experience that launches Plaid Link and exchanges tokens through Firebase Cloud Functions.
- Manual bank-statement uploads (CSV) with on-the-fly spend analysis for teams without Plaid access.
- Authenticated AppShell with sidebar/top nav, responsive cards, and persistent Auth context.
- Dashboard, Transactions, Goals, Coach, and Settings pages populated with Firestore data + interactive UI states.

### Getting started

1. **Install dependencies**

```powershell
npm install
```

2. **Create environment variables** – copy `.env.example` to `.env.local` and fill in your Firebase project values.

```powershell
copy .env.example .env.local
```

3. **Run the development server**

```powershell
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to explore the app.

### Firebase configuration

The Firebase client is initialized in `src/lib/firebase/client.ts`. Provide the following variables:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION` (defaults to `us-central1` if omitted)
- `FIREBASE_FUNCTIONS_BASE_URL` (server-only) – e.g. `https://us-central1-your-project.cloudfunctions.net`

Email/password auth and Google provider are wired to Firebase Auth. Onboarding writes the user profile document in Firestore, while Plaid Link + scheduled transaction syncs run through Firebase Cloud Functions.

### Plaid + Cloud Functions

All Plaid logic lives under `functions/src/plaid.ts` and is exported through callable / HTTP Cloud Functions. To run or deploy them:

1. **Install and build once**

```powershell
cd functions
npm install
npm run build
```

2. **Store Plaid secrets with Firebase Config** (never commit them). Replace the values with your sandbox or production keys:

```powershell
firebase functions:config:set ^
	plaid.client_id="YOUR_PLAID_CLIENT_ID" ^
	plaid.secret="YOUR_PLAID_SECRET" ^
	plaid.env="sandbox" ^
	plaid.webhook_url="https://YOUR_CLOUD_FUNCTION_URL/plaidWebhook"
```

3. **Emulate or deploy**

```powershell
# Local emulators (after configuring Firebase CLI)
npm run serve

# Deploy to Firebase
npm run deploy
```

The web app calls `createLinkToken` and `exchangePublicToken` via Firebase callable functions, so the currently signed-in user must also exist in Firebase Auth. Firestore collections (`accounts`, `transactions`, `plaidItems`) are automatically created/updated by the scheduled sync and webhook handlers.

### Connecting accounts in the UI

- Navigate to **Connect accounts** from the left sidebar (or finish onboarding to be routed there automatically).
- Choose between **Connect automatically** (Plaid Link) or **Upload statements**.
	1. For Plaid, click **Connect an account** to launch Link with the sandbox credentials that match the `plaid.client_id` / `plaid.secret` you stored with `firebase functions:config:set`.
	2. For statements, export a CSV (Date, Description, Amount) from your bank portal, drop it into the uploader, review the analysis, then click **Save & sync** to push transactions + summary into Firestore.
- Once accounts or statements are synced, return to the Dashboard to see updated balances, transactions, and insights; disconnect institutions or remove sample data at any time.

> ℹ️ The web app proxies Plaid requests through `/api/plaid/*` to avoid browser CORS issues. Those routes forward to your deployed Cloud Functions using `FIREBASE_FUNCTIONS_BASE_URL`, so make sure it points at the same region + project as your Firebase Functions.

### Scripts

- `npm run dev` – start Next.js locally.
- `npm run build` – production build.
- `npm run start` – start the built app.
- `npm run lint` – lint the project.

### Next steps

- Swap sample data in `src/lib/sample-data.ts` for Firestore-backed collections (transactions, goals, insights).
- Add Plaid Link + Cloud Functions for secure token exchange.
- Layer in AI-generated insights via Cloud Functions / Vertex / OpenAI depending on compliance requirements.

Happy shipping! 🚀
