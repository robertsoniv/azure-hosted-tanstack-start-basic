Welcome to your new TanStack app! 

# Azure Deployment Ready

This TanStack Start application has been configured for deployment to **Azure App Service**. It includes a custom Node.js HTTP server adapter that bridges TanStack Start's Web Standard Fetch API with Azure's hosting environment.

## What We've Implemented

### 🚀 Custom Server Adapter
A lightweight production server adapter (`server-adapter.js`) that:
- Converts Node.js HTTP requests to Web Standard Request objects
- Handles TanStack Start's SSR, API routes, and server functions
- Efficiently serves static assets from `dist/client/`
- Implements proper streaming for optimal performance
- Handles graceful shutdowns for zero-downtime deployments

**[📖 Read Detailed Server Adapter Documentation →](./SERVER_ADAPTER_INFO.md)**

### 📦 Deployment Configuration
- **`.deploymentignore`**: Optimized to exclude source files and reduce deployment size
- **Production-ready structure**: All necessary files at root level for Azure
- **Environment variable support**: Works with Azure App Service configuration

### 🏗️ Architecture Insights

**Key Learnings:**
- TanStack Start uses a unified server entry point that exports a Web Fetch API handler
- Azure App Service expects traditional Node.js HTTP servers
- The adapter bridges this gap without requiring Express or other frameworks
- Static files are served directly for optimal performance
- SSR, API routes, and server functions all flow through the same handler

**Why Not Azure Functions?**
- Azure Functions V4 doesn't natively support Web Standard Fetch handlers
- TanStack Start needs a persistent HTTP server for SSR
- Cold starts would severely impact SSR performance
- Azure App Service is the recommended hosting solution

**Alternative Considered:**
- Nitro (built into TanStack Start) doesn't have an Azure App Service preset yet
- Custom adapter is simpler and more maintainable for single-platform deployment
- Future migration to Nitro possible if Azure preset becomes available

## Quick Start

### Development
```bash
npm install
npm run dev
```

### Production Build & Test
```bash
npm run build
npm start
```

### Deploy to Azure
See deployment section below for Azure App Service setup.

# Getting Started

To run this application:

```bash
npm install
npm run start
```

# Building For Production

To build this application for production:

```bash
npm run build
```

The build creates:
- `dist/client/` - Static assets (JS, CSS, images)
- `dist/server/` - Server-side code with Fetch handler

## Testing

This project uses [Vitest](https://vitest.dev/) for testing. You can run the tests with:

```bash
npm run test
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.


## Linting & Formatting


This project uses [eslint](https://eslint.org/) and [prettier](https://prettier.io/) for linting and formatting. Eslint is configured using [tanstack/eslint-config](https://tanstack.com/config/latest/docs/eslint). The following scripts are available:

```bash
npm run lint
npm run format
npm run check
```


## Shadcn

Add components using the latest version of [Shadcn](https://ui.shadcn.com/).

```bash
pnpx shadcn@latest add button
```



## Routing
This project uses [TanStack Router](https://tanstack.com/router). The initial setup is a file based router. Which means that the routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add another a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you use the `<Outlet />` component.

Here is an example layout that includes a header:

```tsx
import { Outlet, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { Link } from "@tanstack/react-router";

export const Route = createRootRoute({
  component: () => (
    <>
      <header>
        <nav>
          <Link to="/">Home</Link>
          <Link to="/about">About</Link>
        </nav>
      </header>
      <Outlet />
      <TanStackRouterDevtools />
    </>
  ),
})
```

The `<TanStackRouterDevtools />` component is not required so you can remove it if you don't want it in your layout.

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).


## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
const peopleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/people",
  loader: async () => {
    const response = await fetch("https://swapi.dev/api/people");
    return response.json() as Promise<{
      results: {
        name: string;
      }[];
    }>;
  },
  component: () => {
    const data = peopleRoute.useLoaderData();
    return (
      <ul>
        {data.results.map((person) => (
          <li key={person.name}>{person.name}</li>
        ))}
      </ul>
    );
  },
});
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).

### React-Query

React-Query is an excellent addition or alternative to route loading and integrating it into you application is a breeze.

First add your dependencies:

```bash
npm install @tanstack/react-query @tanstack/react-query-devtools
```

Next we'll need to create a query client and provider. We recommend putting those in `main.tsx`.

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ...

const queryClient = new QueryClient();

// ...

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);

  root.render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
```

You can also add TanStack Query Devtools to the root route (optional).

```tsx
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <ReactQueryDevtools buttonPosition="top-right" />
      <TanStackRouterDevtools />
    </>
  ),
});
```

Now you can use `useQuery` to fetch your data.

```tsx
import { useQuery } from "@tanstack/react-query";

import "./App.css";

function App() {
  const { data } = useQuery({
    queryKey: ["people"],
    queryFn: () =>
      fetch("https://swapi.dev/api/people")
        .then((res) => res.json())
        .then((data) => data.results as { name: string }[]),
    initialData: [],
  });

  return (
    <div>
      <ul>
        {data.map((person) => (
          <li key={person.name}>{person.name}</li>
        ))}
      </ul>
    </div>
  );
}

export default App;
```

You can find out everything you need to know on how to use React-Query in the [React-Query documentation](https://tanstack.com/query/latest/docs/framework/react/overview).

## State Management

Another common requirement for React applications is state management. There are many options for state management in React. TanStack Store provides a great starting point for your project.

First you need to add TanStack Store as a dependency:

```bash
npm install @tanstack/store
```

Now let's create a simple counter in the `src/App.tsx` file as a demonstration.

```tsx
import { useStore } from "@tanstack/react-store";
import { Store } from "@tanstack/store";
import "./App.css";

const countStore = new Store(0);

function App() {
  const count = useStore(countStore);
  return (
    <div>
      <button onClick={() => countStore.setState((n) => n + 1)}>
        Increment - {count}
      </button>
    </div>
  );
}

export default App;
```

One of the many nice features of TanStack Store is the ability to derive state from other state. That derived state will update when the base state updates.

Let's check this out by doubling the count using derived state.

```tsx
import { useStore } from "@tanstack/react-store";
import { Store, Derived } from "@tanstack/store";
import "./App.css";

const countStore = new Store(0);

const doubledStore = new Derived({
  fn: () => countStore.state * 2,
  deps: [countStore],
});
doubledStore.mount();

function App() {
  const count = useStore(countStore);
  const doubledCount = useStore(doubledStore);

  return (
    <div>
      <button onClick={() => countStore.setState((n) => n + 1)}>
        Increment - {count}
      </button>
      <div>Doubled - {doubledCount}</div>
    </div>
  );
}

export default App;
```

We use the `Derived` class to create a new store that is derived from another store. The `Derived` class has a `mount` method that will start the derived store updating.

Once we've created the derived store we can use it in the `App` component just like we would any other store using the `useStore` hook.

You can find out everything you need to know on how to use TanStack Store in the [TanStack Store documentation](https://tanstack.com/store/latest).

# Demo files

Files prefixed with `demo` can be safely deleted. They are there to provide a starting point for you to play around with the features you've installed.

# Deployment to Azure App Service

This application is ready to deploy to Azure App Service with minimal configuration.

## Prerequisites

- Azure subscription
- Azure CLI installed (or use VS Code Azure extension)
- Node.js 20 LTS

## Deployment Steps

### Option 1: Azure CLI (Recommended)

```bash
# Login to Azure
az login

# Create a resource group
az group create --name tanstack-rg --location eastus

# Create an App Service plan
az appservice plan create \
  --name tanstack-plan \
  --resource-group tanstack-rg \
  --sku B1 \
  --is-linux

# Create the web app
az webapp create \
  --resource-group tanstack-rg \
  --plan tanstack-plan \
  --name your-unique-app-name \
  --runtime "NODE:20-lts"

# Configure startup command
az webapp config set \
  --resource-group tanstack-rg \
  --name your-unique-app-name \
  --startup-file "node server-adapter.js"

# Deploy from local Git or use zip deploy
az webapp up --name your-unique-app-name --resource-group tanstack-rg
```

### Option 2: VS Code Azure Extension

1. Install the **Azure App Service** extension
2. Build your project: `npm run build`
3. Right-click on your project → **Deploy to Web App**
4. Follow the prompts to create or select your App Service
5. In Azure Portal, set **Startup Command** to: `node server-adapter.js`

### Option 3: GitHub Actions

Create `.github/workflows/azure-deploy.yml`:

```yaml
name: Deploy to Azure App Service

on:
  push:
    branches: [ main ]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '20'
        
    - name: Install and Build
      run: |
        npm ci
        npm run build
        
    - name: Deploy to Azure
      uses: azure/webapps-deploy@v2
      with:
        app-name: 'your-app-name'
        publish-profile: ${{ secrets.AZURE_WEBAPP_PUBLISH_PROFILE }}
```

## Post-Deployment Configuration

In Azure Portal, configure these settings:

1. **Application Settings**:
   - `NODE_ENV`: `production`
   - `WEBSITE_NODE_DEFAULT_VERSION`: `20-lts`

2. **General Settings**:
   - **Stack**: Node
   - **Node Version**: 20 LTS
   - **Startup Command**: `node server-adapter.js`
   - **Always On**: Enable (prevents cold starts on paid tiers)

3. **Deployment Settings**:
   - Consider enabling continuous deployment from GitHub

## What Gets Deployed

Files included in deployment (see `.deploymentignore` for exclusions):
- ✅ `dist/` folder (built application)
- ✅ `server-adapter.js` (server entry point)
- ✅ `package.json` and `package-lock.json`
- ❌ `src/` (source code - excluded)
- ❌ `node_modules/` (Azure installs these)
- ❌ Configuration files (excluded)

## Verifying Deployment

After deployment, test these endpoints:
- `https://your-app.azurewebsites.net/` - Home page (SSR)
- `https://your-app.azurewebsites.net/demo/start/ssr/full-ssr` - SSR demo
- `https://your-app.azurewebsites.net/demo/start/server-funcs` - Server functions demo
- `https://your-app.azurewebsites.net/demo/api/names` - API route

## Troubleshooting

### App Won't Start
- Check logs in Azure Portal → Log Stream
- Verify startup command is set to `node server-adapter.js`
- Ensure Node version is 20 LTS

### Static Files 404
- Verify `dist/client/` folder was deployed
- Check that build ran successfully before deployment

### 500 Errors
- Check Application Insights logs
- Verify environment variables are set
- Review server-adapter.js error handling

**For detailed server adapter documentation, see [SERVER_ADAPTER_INFO.md](./SERVER_ADAPTER_INFO.md)**

# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).
