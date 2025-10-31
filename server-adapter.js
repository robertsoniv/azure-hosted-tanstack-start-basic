import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';

// Import the TanStack Start server entry
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Dynamically import the server entry from the dist folder
const serverModule = await import('./dist/server/server.js');
const { fetch: fetchHandler } = serverModule.default;

const PORT = process.env.PORT || 3000;
const CLIENT_DIR = join(__dirname, 'dist', 'client');

// MIME type mapping
const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.otf': 'font/otf',
  '.txt': 'text/plain',
};

// Try to serve static file from dist/client
async function tryServeStaticFile(req, res) {
  try {
    // Parse URL to get pathname
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    
    // Security: prevent directory traversal
    if (pathname.includes('..')) {
      return false;
    }
    
    // Construct file path
    const filePath = join(CLIENT_DIR, pathname);
    
    // Check if file exists
    const fileStat = await stat(filePath);
    
    if (!fileStat.isFile()) {
      return false;
    }
    
    // Get file extension for MIME type
    const ext = pathname.substring(pathname.lastIndexOf('.'));
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
    
    // Set headers
    res.statusCode = 200;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', fileStat.size);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    
    // Stream the file
    const readStream = createReadStream(filePath);
    readStream.pipe(res);
    
    return true;
  } catch (error) {
    // File doesn't exist or other error - let TanStack handler deal with it
    return false;
  }
}

// Convert Node.js IncomingMessage to Web Request
function nodeRequestToWebRequest(req) {
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host;
  const url = `${protocol}://${host}${req.url}`;
  
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value) {
      headers.append(key, Array.isArray(value) ? value.join(', ') : value);
    }
  }

  const init = {
    method: req.method,
    headers,
  };

  // Add body for POST/PUT/PATCH requests
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = req;
    init.duplex = "half";
  }

  return new Request(url, init);
}

// Create HTTP server
const server = createServer(async (req, res) => {
  try {
    // First, try to serve as a static file
    const isStaticFile = await tryServeStaticFile(req, res);
    
    if (isStaticFile) {
      // Static file was served successfully
      return;
    }
    
    // Not a static file, pass to TanStack Start handler
    const webRequest = nodeRequestToWebRequest(req);
    const webResponse = await fetchHandler(webRequest);
    
    // Convert Web Response back to Node.js response
    res.statusCode = webResponse.status;
    res.statusMessage = webResponse.statusText;
    
    // Set headers
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    
    // Stream the response body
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
    } else {
      res.end();
    }
  } catch (error) {
    console.error('Server error:', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain');
      res.end('Internal Server Error');
    }
  }
});

server.listen(PORT, () => {
  console.log(`🚀 TanStack Start server running on http://localhost:${PORT}`);
  console.log(`📁 Serving static files from: ${CLIENT_DIR}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});