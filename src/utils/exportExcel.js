import { format } from 'date-fns';

export async function exportToExcel(data, columns, filename) {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.json_to_sheet(
    data.map((row) => {
      const obj = {};
      columns.forEach((col) => {
        obj[col.header] = col.accessor(row);
      });
      return obj;
    })
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, filename);
}

export function exportClaimsToExcel(claims, fromDate, toDate, tabName = 'Claims', urnLabel = 'URN') {
  const columns = [
    { header: urnLabel, accessor: (r) => r.urn },
    {
      header: 'Status Updates',
      accessor: (r) =>
        (r.status_entries || [])
          .map((e) => `[${format(new Date(e.created_at), 'MMM d, yyyy h:mm a')}] ${e.user_name}: ${e.status_text}`)
          .join('\n') || r.status_latest || '',
    },
    { header: 'Created By', accessor: (r) => r.created_by },
    { header: 'Entry Date', accessor: (r) => r.entry_date },
    { header: 'Created At', accessor: (r) => r.created_at ? format(new Date(r.created_at), 'MMM d, yyyy h:mm a') : '' },
    { header: 'Last Updated', accessor: (r) => r.updated_at ? format(new Date(r.updated_at), 'MMM d, yyyy h:mm a') : '' },
    { header: 'Resolved', accessor: (r) => (r.resolved ? 'Yes' : 'No') },
    { header: 'Attachments', accessor: (r) => r.attachment_count || 0 },
  ];

  const filename = `${tabName}_${fromDate}_to_${toDate}.xlsx`;
  exportToExcel(claims, columns, filename);
}

export function exportTransactionsToExcel(transactions, fromDate, toDate, urnLabel = 'URN') {
  const columns = [
    { header: urnLabel, accessor: (r) => r.urn },
    { header: 'First Name', accessor: (r) => r.first_name },
    { header: 'Description', accessor: (r) => r.description },
    { header: 'Added By', accessor: (r) => r.created_by },
    { header: 'Entry Date', accessor: (r) => r.entry_date },
    { header: 'Created At', accessor: (r) => r.created_at ? format(new Date(r.created_at), 'MMM d, yyyy h:mm a') : '' },
  ];

  const filename = `Transactions_${fromDate}_to_${toDate}.xlsx`;
  exportToExcel(transactions, columns, filename);
}

export function exportAuditLogToExcel(entries, fromDate, toDate, urnLabel = 'URN') {
  const columns = [
    { header: 'Timestamp', accessor: (r) => r.timestamp ? format(new Date(r.timestamp), 'MMM d, yyyy h:mm a') : '' },
    { header: 'User', accessor: (r) => r.user_name },
    { header: 'Role', accessor: (r) => r.role },
    { header: 'Action', accessor: (r) => r.type },
    { header: urnLabel, accessor: (r) => r.urn },
    { header: 'Detail', accessor: (r) => r.detail },
  ];

  const filename = `AuditLog_${fromDate}_to_${toDate}.xlsx`;
  exportToExcel(entries, columns, filename);
}
