import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/transactions
  if (req.method === 'GET') {
    const urnFilter = url.searchParams.get('urn');
    const fromDate = url.searchParams.get('from');
    const toDate = url.searchParams.get('to');
    const allDates = url.searchParams.get('all_dates') === 'true';

    let query = supabase.from('transactions').select('*');

    if (urnFilter) {
      query = query.ilike('urn', `%${urnFilter}%`);
    }

    if (!allDates) {
      if (fromDate && toDate) {
        query = query.gte('entry_date', fromDate).lte('entry_date', toDate);
      } else {
        const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)
          .toISOString().split('T')[0];
        query = query.gte('entry_date', thirtyOneDaysAgo);
      }
    }

    query = query.order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) return errorResponse(error.message, 500);

    const txList = data || [];

    // Fetch updates for all transactions in parallel
    if (txList.length > 0) {
      const ids = txList.map((t) => t.id);
      const { data: updates } = await supabase
        .from('transaction_updates')
        .select('*')
        .in('transaction_id', ids)
        .order('created_at', { ascending: true });

      const updatesByTxId = {};
      (updates || []).forEach((u) => {
        if (!updatesByTxId[u.transaction_id]) updatesByTxId[u.transaction_id] = [];
        updatesByTxId[u.transaction_id].push(u);
      });

      txList.forEach((tx) => {
        tx.updates = updatesByTxId[tx.id] || [];
      });
    }

    return jsonResponse(txList);
  }

  // POST /api/transactions
  if (req.method === 'POST') {
    const { urn, first_name, description, created_by } = await req.json();

    if (!created_by) {
      return errorResponse('created_by is required', 400);
    }
    if (urn && !/^\d{7}$/.test(urn)) {
      return errorResponse('URN must be exactly 7 digits', 400);
    }

    const { data, error } = await supabase
      .from('transactions')
      .insert({
        urn: urn || '',
        first_name: first_name || '',
        description: description || '',
        created_by,
      })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);

    return jsonResponse(data, 201);
  }

  // PATCH /api/transactions?id=X
  if (req.method === 'PATCH') {
    if (auth.role !== 'admin') {
      return errorResponse('Admin access required', 403);
    }

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const body = await req.json();
    const updateData = { updated_at: new Date().toISOString() };
    if (body.urn !== undefined) updateData.urn = body.urn;
    if (body.first_name !== undefined) updateData.first_name = body.first_name;
    if (body.description !== undefined) updateData.description = body.description;

    const { data, error } = await supabase
      .from('transactions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);

    return jsonResponse(data);
  }

  // DELETE /api/transactions?id=X
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') {
      return errorResponse('Admin access required', 403);
    }

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);

    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/transactions',
};
