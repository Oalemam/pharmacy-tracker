import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { jsonResponse, errorResponse, handleOptions, setCookie, clearCookie } from './_shared/response.js';

const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;
const USER_PASSWORD_HASH = process.env.USER_PASSWORD_HASH;

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const url = new URL(req.url);
  const path = url.pathname.split('/').pop();

  if (req.method === 'POST' && path === 'login') {
    try {
      const { password } = await req.json();
      if (!password) return errorResponse('Password required', 400);

      const isAdmin = bcrypt.compareSync(password, ADMIN_PASSWORD_HASH);
      const isUser = !isAdmin && bcrypt.compareSync(password, USER_PASSWORD_HASH);

      if (!isAdmin && !isUser) {
        return errorResponse('Invalid password', 401);
      }

      const role = isAdmin ? 'admin' : 'user';
      const token = jwt.sign({ role }, JWT_SECRET);

      return jsonResponse({ role }, 200, {
        'Set-Cookie': setCookie('auth', token),
      });
    } catch (err) {
      return errorResponse('Login failed: ' + err.message, 500);
    }
  }

  if (req.method === 'POST' && path === 'logout') {
    return jsonResponse({ message: 'Logged out' }, 200, {
      'Set-Cookie': clearCookie('auth'),
    });
  }

  if (req.method === 'GET' && path === 'verify') {
    try {
      const cookieHeader = req.headers.get('cookie') || '';
      const match = cookieHeader.match(/(?:^|;\s*)auth=([^;]*)/);
      if (!match) return errorResponse('Not authenticated', 401);
      const decoded = jwt.verify(match[1], JWT_SECRET);
      return jsonResponse({ role: decoded.role });
    } catch {
      return errorResponse('Invalid token', 401);
    }
  }

  return errorResponse('Not found', 404);
};

export const config = {
  path: ['/api/auth/login', '/api/auth/logout', '/api/auth/verify'],
};
