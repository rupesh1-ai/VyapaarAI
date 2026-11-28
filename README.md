# VyapaarAI — multi-shop owner build

A local-first React + FastAPI prototype with account sign-up/login and isolated shop workspaces. Each account creates its own shop; product, sale, expense, customer and payment queries are filtered by the authenticated `shop_id` on the API.

## Requirements
- Python 3.12 recommended
- Node.js 20+ recommended

## Windows quick start
1. Extract this folder.
2. Double-click `START_VYAPAARAI.bat`.
3. Open `http://localhost:5173/` if the browser does not open.
4. Create an account with your name, shop name, email and a password of at least 8 characters.

The startup script creates a Python virtual environment, installs dependencies and starts both services. Keep the terminal windows open.

## Local database and accounts
- SQLite database: `backend/vyapaarai.db` (created automatically).
- Passwords are stored as PBKDF2-HMAC-SHA256 hashes, not plain text.
- API sessions are signed and expire after seven days.
- Every business table contains `shop_id`; protected API endpoints filter by the authenticated shop. Do not remove these filters.
- A new account receives its own sample products, sales and expenses for demo purposes. These are sample records, not real transactions.
- This is a development/demo authentication implementation. Before public production deployment, set a strong random `APP_SECRET`, use HTTPS, configure explicit CORS origins, add rate limiting, account recovery and email verification, and use a managed identity provider.

## Supabase (hosted database) readiness
This package includes `supabase/schema.sql`, which defines the PostgreSQL tables and Row Level Security (RLS) policies for a hosted Supabase version. The current runnable build uses SQLite locally; the Supabase schema is a migration foundation, not an active cloud connection. To prepare the hosted database:
1. Create a free project at https://supabase.com/.
2. Open **SQL Editor** in the Supabase dashboard.
3. Run the contents of `supabase/schema.sql`.
4. Enable email/password authentication in **Authentication → Providers**.
5. In a production migration, switch the frontend to Supabase Auth and the API/data layer to Supabase/Postgres using the project's URL and anon key. Never expose the `service_role` key in browser code.

**Important distinction:** the runnable application in this ZIP currently uses local SQLite and its own development auth endpoints. The Supabase SQL schema is prepared with RLS policies, but the running app is not yet connected to a Supabase project. No cloud database is created until you create a Supabase project and configure the integration.

## API
- `GET /api/health` public health check
- `POST /api/auth/signup` create user and shop
- `POST /api/auth/login` sign in
- `GET /api/auth/me` current user (Bearer token)
- All shop data endpoints require the returned Bearer token.

## Environment
Copy `.env.example` if you later run with environment variables. Keep secrets out of GitHub.
