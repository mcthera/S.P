# Student Budget Planner

## Run locally

```powershell
npm install
npm start
```

Open `http://localhost:3000`.

## Deploy on Railway

1. Create a Railway project and deploy this folder from a GitHub repository or the Railway CLI.
2. Add variables named `NODE_ENV=production` and `JWT_SECRET` in the Railway service settings. Use a unique random value for `JWT_SECRET`.
3. Add a Railway volume mounted at `/app/data`. SQLite data is stored at `/app/data/budget.sqlite`.
4. Generate a public domain for the service and open it in a browser.

The volume is required because the default container filesystem is not permanent between deployments.