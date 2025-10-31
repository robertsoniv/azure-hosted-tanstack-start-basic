# TanStack Start Server Adapter for Azure App Service

## Overview

The `server-adapter.js` file is a custom Node.js HTTP server adapter that bridges TanStack Start's Web Standard Fetch API handler with Azure App Service's Node.js hosting environment. This adapter is necessary because TanStack Start outputs a production server that uses modern Web Standard APIs (Request/Response objects), while traditional Node.js servers use the `http.IncomingMessage` and `http.ServerResponse` APIs.

## Why is This Needed?

### The Challenge

**TanStack Start's Output:**
- Exports a `fetch` handler that expects Web Standard `Request` objects
- Returns Web Standard `Response` objects
- Built for modern edge runtimes and serverless platforms

**Azure App Service Expects:**
- Traditional Node.js HTTP server
- Uses `http.IncomingMessage` and `http.ServerResponse`
- Requires a persistent HTTP server process

**The Adapter's Role:**
- Converts Node.js HTTP requests to Web Standard Request objects
- Converts Web Standard Response objects back to Node.js HTTP responses
- Serves static files from `dist/client/` efficiently
- Handles the full request/response lifecycle

## Architecture

```
┌─────────────────┐
│  Azure App      │
│  Service        │
└────────┬────────┘
         │ HTTP Request
         ▼
┌─────────────────────────────────────────┐
│     server-adapter.js                   │
│  ┌───────────────────────────────────┐  │
│  │  1. Static File Handler           │  │
│  │     (tryServeStaticFile)          │  │
│  └───────────┬───────────────────────┘  │
│              │ Not Found                │
│              ▼                          │
│  ┌───────────────────────────────────┐  │
│  │  2. Request Converter             │  │
│  │     (nodeRequestToWebRequest)     │  │
│  └───────────┬───────────────────────┘  │
│              │ Web Request              │
│              ▼                          │
│  ┌───────────────────────────────────┐  │
│  │  3. TanStack Start Fetch Handler │  │
│  │     (from dist/server/server.js)  │  │
│  └───────────┬───────────────────────┘  │
│              │ Web Response             │
│              ▼                          │
│  ┌───────────────────────────────────┐  │
│  │  4. Response Converter & Stream   │  │
│  └───────────┬───────────────────────┘  │
└──────────────┼───────────────────────────┘
               │ HTTP Response
               ▼
         ┌──────────┐
         │  Client  │
         └──────────┘
```

## Key Components

### 1. Static File Handler (`tryServeStaticFile`)

**Purpose:** Efficiently serve static assets (JS, CSS, images) from `dist/client/` without invoking the full TanStack Start handler.

**How it Works:**
```javascript
async function tryServeStaticFile(req, res)
```

**Process:**
1. **Parse URL:** Extracts the pathname from the request
2. **Security Check:** Prevents directory traversal attacks (rejects paths with `..`)
3. **File Lookup:** Checks if file exists in `dist/client/` directory
4. **MIME Type Detection:** Determines correct Content-Type header based on file extension
5. **Response Headers:** Sets appropriate headers including cache control
6. **File Streaming:** Uses `createReadStream` for efficient file delivery
7. **Returns:** `true` if file was served, `false` if not found (passes to TanStack handler)

**Key Features:**
- ✅ **Security:** Directory traversal protection
- ✅ **Performance:** Direct file streaming, no buffering
- ✅ **Caching:** Sets aggressive cache headers for production assets
- ✅ **Efficiency:** Only reads file stats, not content, to check existence

**MIME Types Supported:**
- HTML, JavaScript, CSS, JSON
- Images: PNG, JPG, GIF, SVG, ICO, WebP
- Fonts: WOFF, WOFF2, TTF, EOT, OTF
- Text files

### 2. Request Converter (`nodeRequestToWebRequest`)

**Purpose:** Convert Node.js `http.IncomingMessage` to Web Standard `Request` object.

**How it Works:**
```javascript
function nodeRequestToWebRequest(req)
```

**Process:**
1. **URL Construction:**
   - Respects `x-forwarded-proto` header (for Azure load balancers)
   - Uses `host` header for domain
   - Constructs full URL string

2. **Headers Conversion:**
   - Iterates through Node.js headers object
   - Creates Web Standard `Headers` object
   - Handles array values (joins with commas)

3. **Request Body Handling:**
   - For POST/PUT/PATCH requests, passes the request stream as body
   - **Critical:** Sets `duplex: 'half'` option (required for Node.js Fetch API)
   - GET/HEAD requests have no body

4. **Returns:** Web Standard `Request` object

**Key Technical Details:**

```javascript
init.duplex = "half";
```
This line is **essential**. Without it, you'll get:
```
TypeError: RequestInit: duplex option is required when sending a body.
```

The `duplex: 'half'` option tells the Fetch API that:
- The request body is a readable stream (from Node.js)
- Only one direction of the stream will be used (half-duplex, not full-duplex)
- This is a requirement of the WHATWG Fetch specification when using streams

### 3. TanStack Start Fetch Handler

**Purpose:** Process the request through TanStack Start's full-stack framework.

**What It Does:**
- **Server-Side Rendering (SSR):** Renders React components on the server
- **API Routes:** Handles API endpoints defined in your routes
- **Server Functions:** Executes server-only functions called from client code
- **Routing:** Matches URL to appropriate route handler
- **Data Loading:** Runs loaders before rendering

**How It's Invoked:**
```javascript
const webResponse = await fetchHandler(webRequest);
```

The `fetchHandler` is imported from the built TanStack Start server:
```javascript
const serverModule = await import('./dist/server/server.js');
const { fetch: fetchHandler } = serverModule.default;
```

### 4. Response Converter & Streaming

**Purpose:** Convert Web Standard `Response` back to Node.js HTTP response and stream the body.

**How it Works:**

**Step 1: Status & Headers**
```javascript
res.statusCode = webResponse.status;
res.statusMessage = webResponse.statusText;

webResponse.headers.forEach((value, key) => {
  res.setHeader(key, value);
});
```

**Step 2: Body Streaming**
```javascript
if (webResponse.body) {
  const reader = webResponse.body.getReader();
  const pump = async () => {
    const { done, value } = await reader.read();
    if (done) {
      res.end();
      return;
    }
    res.write(value);
    await pump();
  };
  await pump();
}
```

**Why Streaming?**
- ✅ **Memory Efficient:** Doesn't buffer entire response in memory
- ✅ **Progressive Rendering:** Client receives content as it's generated
- ✅ **SSR Optimization:** HTML can be streamed chunk by chunk
- ✅ **Better UX:** Faster time-to-first-byte

**The Pump Pattern:**
- Recursively reads chunks from the Web Standard ReadableStream
- Writes each chunk to the Node.js response
- Ends the response when stream is complete

### 5. Error Handling

**Purpose:** Gracefully handle errors and prevent server crashes.

**Key Protection:**
```javascript
catch (error) {
  console.error('Server error:', error);
  if (!res.headersSent) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Internal Server Error');
  }
}
```

**Why `!res.headersSent` Check?**
- Once headers are sent, you can't change status code
- This prevents crashes if error occurs mid-stream
- Only sends error response if we haven't started sending yet

### 6. Server Lifecycle

**Startup:**
```javascript
server.listen(PORT, () => {
  console.log(`🚀 TanStack Start server running on http://localhost:${PORT}`);
  console.log(`📁 Serving static files from: ${CLIENT_DIR}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
```

**Graceful Shutdown:**
```javascript
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});
```

- **SIGTERM** is sent by Azure App Service during deployment/restart
- Allows server to finish pending requests before shutting down
- Prevents dropped connections during deployment

## Request Flow Examples

### Example 1: Static File Request

```
GET /assets/main-X1dWVj4X.js
↓
tryServeStaticFile()
  → File exists in dist/client/assets/
  → Set Content-Type: application/javascript
  → Set Cache-Control: public, max-age=31536000, immutable
  → Stream file directly to response
  → Return 200 OK
✓ Complete (fast path, no TanStack processing)
```

### Example 2: SSR Page Request

```
GET /demo/start/ssr/full-ssr
↓
tryServeStaticFile()
  → File not found in dist/client/
  → Return false
↓
nodeRequestToWebRequest()
  → Create Web Request object
↓
fetchHandler(webRequest)
  → TanStack Router matches route
  → Run loader functions
  → Render React components to HTML stream
  → Return Web Response with HTML
↓
Stream Response Body
  → Read chunks from Web Response
  → Write chunks to Node.js response
  → Client receives progressive HTML
✓ Complete (SSR path)
```

### Example 3: Server Function Call (POST)

```
POST /server-fn/c3d51a2437c8f8
Content-Type: application/json
Body: {"data": "test"}
↓
tryServeStaticFile()
  → Not a static file request
  → Return false
↓
nodeRequestToWebRequest()
  → Create Web Request object
  → Include body stream
  → Set duplex: "half"
↓
fetchHandler(webRequest)
  → TanStack processes server function
  → Executes server-side code
  → Returns result
↓
Stream Response
  → Return JSON result to client
✓ Complete (API path)
```

## Performance Characteristics

### Static Files
- **Speed:** ~1-5ms (file system read + stream)
- **Memory:** Minimal (streaming, no buffering)
- **Cache:** Browser caches with immutable header
- **Scalability:** Excellent (direct I/O)

### SSR Requests
- **Speed:** ~50-200ms (depends on component complexity)
- **Memory:** Moderate (streaming HTML generation)
- **Cache:** Configurable per route
- **Scalability:** Good (but more CPU intensive than static)

### Server Functions
- **Speed:** Varies (depends on function logic)
- **Memory:** Depends on function implementation
- **Cache:** Usually not cached
- **Scalability:** Good (unless function is expensive)

## Environment Variables

### Required
- `PORT`: Port number (Azure sets automatically, defaults to 3000 locally)

### Optional
- `NODE_ENV`: Set to `production` in Azure App Service

### Azure-Provided
- `x-forwarded-proto`: Protocol (http/https) from load balancer
- `host`: Hostname from request

## Comparison with Alternatives

### vs. Express.js
**Our Adapter:**
- ✅ Lightweight (~170 lines)
- ✅ No dependencies beyond Node.js built-ins
- ✅ Optimized for TanStack Start specifically
- ❌ No middleware ecosystem

**Express:**
- ❌ Larger dependency
- ✅ Rich middleware ecosystem
- ❌ Extra abstraction layer

### vs. Nitro (with Azure preset)
**Our Adapter:**
- ✅ Simple and direct
- ✅ Easy to understand and debug
- ✅ Works now (no waiting for preset)
- ❌ Single platform (Azure)

**Nitro:**
- ✅ Multi-platform support
- ✅ Officially supported path
- ❌ No Azure App Service preset yet
- ❌ More complex configuration

### vs. @hattip/adapter-node
**Our Adapter:**
- ✅ No external dependencies
- ✅ Tailored to our needs
- ✅ We maintain it

**HatTip:**
- ✅ Battle-tested
- ✅ Community-maintained
- ❌ Extra dependency
- ❌ May be overkill

## Troubleshooting

### Issue: 404 for Static Files
**Symptom:** Assets like JS/CSS return 404
**Solution:** Check that `dist/client/` exists and contains files
**Command:** `npm run build` to regenerate dist folder

### Issue: "duplex option is required"
**Symptom:** POST requests fail with duplex error
**Solution:** Ensure line 103 has `init.duplex = "half";`

### Issue: SIGTERM Not Handled
**Symptom:** Connections drop during Azure deployment
**Solution:** Ensure lines 166-171 handle SIGTERM signal

### Issue: Memory Leaks
**Symptom:** Memory usage grows over time
**Solution:** Check that response streams are properly ended
**Debug:** Look for missing `res.end()` calls

### Issue: Slow Static File Serving
**Symptom:** Static files take long to load
**Solution:** Ensure cache headers are set (line 69)
**Check:** Verify streaming is used, not buffering

## Best Practices

### ✅ DO
- Keep the adapter at project root
- Test locally before deploying: `npm run build && npm start`
- Monitor Azure App Service logs for errors
- Use environment variables for configuration
- Let Azure install `node_modules` (don't deploy them)

### ❌ DON'T
- Don't modify the adapter unless necessary
- Don't buffer large files in memory
- Don't skip the `duplex: "half"` option
- Don't ignore SIGTERM signals
- Don't serve `node_modules/` as static files

## Deployment Checklist

- [ ] Build the application: `npm run build`
- [ ] Test locally: `npm start`
- [ ] Verify `dist/client/` contains static assets
- [ ] Verify `dist/server/server.js` exists
- [ ] Ensure `package.json` has `"start": "node server-adapter.js"`
- [ ] Create `.deploymentignore` to exclude source files
- [ ] Set Azure App Service Node version to 20 LTS
- [ ] Configure startup command: `node server-adapter.js`
- [ ] Deploy and monitor logs

## Future Improvements

Potential enhancements for the adapter:

1. **Compression:** Add gzip/brotli compression for responses
2. **ETag Support:** Implement conditional requests for static files
3. **Health Check Endpoint:** Add `/health` for Azure monitoring
4. **Request Logging:** Add structured logging for debugging
5. **Rate Limiting:** Add basic rate limiting for production
6. **Static File CDN:** Integrate with Azure CDN for better performance

## Related Documentation

- [TanStack Start Documentation](https://tanstack.com/start)
- [Azure App Service Node.js Guide](https://learn.microsoft.com/en-us/azure/app-service/)
- [WHATWG Fetch Standard](https://fetch.spec.whatwg.org/)
- [Node.js HTTP Module](https://nodejs.org/api/http.html)
- [Node.js Stream API](https://nodejs.org/api/stream.html)

## Conclusion

This adapter is a lightweight, purpose-built solution for running TanStack Start on Azure App Service. It handles the impedance mismatch between Web Standard APIs and Node.js HTTP APIs while providing efficient static file serving and proper error handling. The implementation is production-ready and optimized for Azure's hosting environment.

