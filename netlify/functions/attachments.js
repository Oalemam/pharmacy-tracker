import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/attachments?claim_id=X
  if (req.method === 'GET') {
    const claimId = url.searchParams.get('claim_id');
    if (!claimId) return errorResponse('claim_id required', 400);

    const { data, error } = await supabase
      .from('claim_attachments')
      .select('*')
      .eq('claim_id', claimId)
      .order('uploaded_at', { ascending: false });

    if (error) return errorResponse(error.message, 500);

    // Generate signed URLs for each attachment
    const attachmentsWithUrls = await Promise.all(
      (data || []).map(async (att) => {
        const { data: urlData } = await supabase.storage
          .from('attachments')
          .createSignedUrl(att.storage_path, 3600); // 1 hour expiry
        return {
          ...att,
          download_url: urlData?.signedUrl || null,
        };
      })
    );

    return jsonResponse(attachmentsWithUrls);
  }

  // POST /api/attachments
  if (req.method === 'POST') {
    const body = await req.json();
    const { claim_id, urn, file_name, file_data, uploaded_by } = body;

    if (!claim_id || !file_name || !file_data || !uploaded_by) {
      return errorResponse('claim_id, file_name, file_data, and uploaded_by are required', 400);
    }

    // Decode base64
    const buffer = Buffer.from(file_data, 'base64');
    const storagePath = `claims/${claim_id}/${Date.now()}_${file_name}`;

    // Upload to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from('attachments')
      .upload(storagePath, buffer, {
        contentType: 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) return errorResponse('Upload failed: ' + uploadError.message, 500);

    // Insert metadata
    const { data: attachment, error: dbError } = await supabase
      .from('claim_attachments')
      .insert({
        claim_id,
        urn: urn || '',
        file_name,
        storage_path: storagePath,
        uploaded_by,
      })
      .select()
      .single();

    if (dbError) return errorResponse(dbError.message, 500);

    // Log event
    await supabase.from('claim_events').insert({
      claim_id,
      urn: urn || '',
      event_type: 'attachment_added',
      detail: file_name,
      user_name: uploaded_by,
      role: auth.role,
    });

    return jsonResponse(attachment, 201);
  }

  // DELETE /api/attachments?id=X
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') {
      return errorResponse('Admin access required', 403);
    }

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    // Get the attachment to find storage path
    const { data: att } = await supabase
      .from('claim_attachments')
      .select('*')
      .eq('id', id)
      .single();

    if (!att) return errorResponse('Attachment not found', 404);

    // Remove from storage
    await supabase.storage.from('attachments').remove([att.storage_path]);

    // Remove from DB
    await supabase.from('claim_attachments').delete().eq('id', id);

    // Log event
    await supabase.from('claim_events').insert({
      claim_id: att.claim_id,
      urn: att.urn,
      event_type: 'attachment_removed',
      detail: att.file_name,
      user_name: 'Admin',
      role: 'admin',
    });

    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/attachments',
};
