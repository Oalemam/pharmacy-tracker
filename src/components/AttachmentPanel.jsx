import { useState, useEffect, useCallback } from 'react';
import NameAutocomplete from './NameAutocomplete';
import { formatDateTime } from '../utils/dateHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';

export default function AttachmentPanel({ isOpen, onClose, claimId, urn, role, names = [] }) {
  const urnLabel = useUrnLabel();
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [preview, setPreview] = useState(null);

  const fetchAttachments = useCallback(async () => {
    if (!claimId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/attachments?claim_id=${claimId}`, { credentials: 'include' });
      if (res.ok) setAttachments(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [claimId]);

  useEffect(() => {
    if (isOpen && claimId) fetchAttachments();
  }, [isOpen, claimId, fetchAttachments]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  const handleUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !uploadName.trim()) return;

    setUploading(true);
    try {
      for (const file of files) {
        const base64 = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.readAsDataURL(file);
        });

        await fetch('/api/attachments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            claim_id: claimId,
            urn: urn || '',
            file_name: file.name,
            file_data: base64,
            uploaded_by: uploadName.trim(),
          }),
        });
      }
      await fetchAttachments();
    } catch (err) {
      alert('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (attId) => {
    if (!confirm('Permanently remove this document?')) return;
    try {
      await fetch(`/api/attachments?id=${attId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      await fetchAttachments();
    } catch (err) {
      alert('Delete failed');
    }
  };

  const isPreviewable = (fileName) => {
    const ext = fileName.toLowerCase().split('.').pop();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'pdf'].includes(ext);
  };

  const isImage = (fileName) => {
    const ext = fileName.toLowerCase().split('.').pop();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#18282E] border-l border-slate-200 dark:border-[#2D3E44] w-full max-w-md h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-[#2D3E44]">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Attached Documents</h2>
            <span className="text-xs font-mono text-teal-600 dark:text-[#00C7B7]">{urnLabel}: {urn}</span>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">✕</button>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="text-center py-10 text-slate-400 text-xs">Loading files...</div>
          ) : attachments.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-xl">
              No files attached to this claim
            </div>
          ) : (
            attachments.map((att) => (
              <div key={att.id} className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-[#0E1E25] rounded-xl border border-slate-200 dark:border-[#2D3E44]">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{att.file_name}</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">{att.uploaded_by} &bull; {formatDateTime(att.uploaded_at)}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isPreviewable(att.file_name) && (
                    <button
                      onClick={() => setPreview(att)}
                      className="px-2 py-1 text-[11px] font-medium text-teal-600 dark:text-[#00C7B7] hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded transition cursor-pointer"
                    >
                      View
                    </button>
                  )}
                  {att.download_url && (
                    <a
                      href={att.download_url}
                      download={att.file_name}
                      className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#22353D] rounded transition cursor-pointer"
                    >
                      Get
                    </a>
                  )}
                  {role === 'admin' && (
                    <button
                      onClick={() => handleDelete(att.id)}
                      className="px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition cursor-pointer"
                    >
                      Del
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Preview Area */}
        {preview && (
          <div className="border-t border-slate-200 dark:border-[#2D3E44] p-4 bg-slate-100 dark:bg-[#0E1E25] max-h-64 overflow-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono truncate text-slate-700 dark:text-slate-300">{preview.file_name}</span>
              <button onClick={() => setPreview(null)} className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer">Close</button>
            </div>
            {isImage(preview.file_name) ? (
              <img src={preview.download_url} alt={preview.file_name} className="max-w-full rounded border border-slate-300 dark:border-[#2D3E44]" />
            ) : (
              <iframe src={preview.download_url} className="w-full h-48 rounded border border-slate-300 dark:border-[#2D3E44]" title={preview.file_name} />
            )}
          </div>
        )}

        {/* Upload Section */}
        <div className="border-t border-slate-200 dark:border-[#2D3E44] p-4 bg-white dark:bg-[#18282E] space-y-3">
          <NameAutocomplete
            value={uploadName}
            onChange={setUploadName}
            names={names}
            placeholder="Your name for verification"
            className="w-full !py-1.5 !text-xs"
          />
          <label className={`w-full flex items-center justify-center gap-2 py-2.5 border border-dashed rounded-xl cursor-pointer transition text-xs font-medium ${
            uploadName.trim()
              ? 'border-teal-500/50 bg-teal-500/5 hover:bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]'
              : 'border-slate-300 dark:border-[#2D3E44] text-slate-400 cursor-not-allowed'
          }`}>
            <span>{uploading ? 'Attaching file...' : '+ Upload Document'}</span>
            <input
              type="file"
              multiple
              onChange={handleUpload}
              disabled={!uploadName.trim() || uploading}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
