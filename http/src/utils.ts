// import EventEmitter from 'events';

import { IncomingMessage, ServerResponse } from "http";
import { HttpContext } from "./types";

export type CompiledRoute = {
  regex: RegExp;
  keys: string[];
};

export function compileRoute(path: string): CompiledRoute {
  const keys: string[] = [];

  const eascaped = path.replace(/\/:([A-Za-z0-9]+)/g, (key: string) => {
    keys.push(key.substring(2));
    return '/([^/]+)';
  });

  return {
    regex: new RegExp(`^${eascaped}$`),
    keys
  };
}

export function createHttpContext(req: IncomingMessage, res: ServerResponse): HttpContext {
  const response: HttpContext['res'] = {
    status: (code: number) => {
      res.statusCode = code;
      return response;
    },
    header: (name: string, value: string) => {
      res.setHeader(name, value);
      return response;
    },
    json: (data: unknown, status?: number) => {
      if (status) {
        res.statusCode = status;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    },
    text: (data: string, status?: number) => {
      if (status) {
        res.statusCode = status;
      }
      res.setHeader('Content-Type', 'text/plain');
      res.end(data);
    }
  }

  return {
    req: {
      method: req.method ?? '',
      path: req.url ?? '',
      query: {},
      params: {},
      headers: req.headers as Record<string, string>,
    },
    res: response
  }
}

// const urls = [
//   '/users/123/orders/456',
//   '/users/user-123/orders/order_456',
//   '/users/john.doe/orders/order+123',
//   '/users/user%20123/orders/order%20456',
//   '/users/caf%C3%A9/orders/456'
// ];

// urls.forEach((url) => {
//   const match = url.match(compiled.regex);
//   if (match) {
//     console.log(match)
//     const params = Object.fromEntries(
//       compiled.keys.map((key, index) => [
//         key,
//         decodeURIComponent(match[index + 1])
//       ])
//     );

//     console.log(params);
//   }
// });

// const eventEmitter = new EventEmitter();

// function get(url: string, callback?: (data: unknown) => void): void {
//   eventEmitter.on('request', (req) => {
//     if (req.method === 'GET' && req.url === url) {
//       console.log(`GET request received for ${req.url}`);
//       callback?.(req.data);
//     } else if (req.method === 'GET' && req.url.startsWith(url)) {
//       console.log(`GET request received for ${req.url}`);
//       callback?.(req.data);
//     } else if (req.method === 'GET' && req.url.includes(url)) {
//       console.log(`GET request received for ${req.url}`);
//       callback?.(req.data);
//     }
//   });
// }

// get('/api/products', (data) => {
//   console.log('Products:', data);
// });

// get('/api/products/{id}', (data) => {
//   console.log('Products path parameter:', data);
// });

// get('/api/users/{id}', (data) => {
//   console.log('User path parameter:', data);
// });

// get('/api/users/{id}/orders', (data) => {
//   console.log('User orders:', data);
// });

// eventEmitter.emit('request', {
//   url: '/api/products',
//   method: 'GET',
//   data: [{ id: 1, name: 'Product A' }, { id: 2, name: 'Product B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/products?page=1',
//   method: 'GET',
//   data: [{ id: 1, name: 'Product A' }, { id: 2, name: 'Product B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/products?category=books',
//   method: 'GET',
//   data: [{ id: 1, name: 'Product A' }, { id: 2, name: 'Product B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/products?page=1&sort=name',
//   method: 'GET',
//   data: [{ id: 1, name: 'Product A' }, { id: 2, name: 'Product B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/products?category=books&page=2',
//   method: 'GET',
//   data: [{ id: 1, name: 'Product A' }, { id: 2, name: 'Product B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/users',
//   method: 'GET',
//   data: [{ id: 1, name: 'User A' }, { id: 2, name: 'User B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/users?page=1',
//   method: 'GET',
//   data: [{ id: 1, name: 'User A' }, { id: 2, name: 'User B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/users/101',
//   method: 'GET',
//   data: [{ id: 1, name: 'User A' }, { id: 2, name: 'User B' }],
// });

// eventEmitter.emit('request', {
//   url: '/api/users/101/orders',
//   method: 'GET',
//   data: [{ id: 1, name: 'User A' }, { id: 2, name: 'User B' }],
// });
