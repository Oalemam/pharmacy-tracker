import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

export function verifyAuth(req) {
  try {
    const cookieHeader = req.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)auth=([^;]*)/);
    if (!match) return null;
    const token = match[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    return { role: decoded.role };
  } catch {
    return null;
  }
}

export function requireAuth(req) {
  const auth = verifyAuth(req);
  if (!auth) {
    throw new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return auth;
}
