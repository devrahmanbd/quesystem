/** Wave 2 extraction from root.tsx (behaviour preserved): audit log panel. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listAuditLog } from "@/lib/admin.functions";
import { usePagination } from "@/hooks/use-pagination";
import { TablePager } from "@/components/admin/table-pager";

export function AuditPanel() {
  const auditFn = useServerFn(listAuditLog);
  const { data: log } = useQuery({ queryKey: ["audit-log"], queryFn: () => auditFn() });
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(log, 20);
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Metadata</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 text-muted-foreground">
                  {new Date(row.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{row.action}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {row.target_type} {row.target_id?.slice(0, 8)}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {JSON.stringify(row.metadata)}
                </td>
              </tr>
            ))}
            {total === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  No activity yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager
        page={page}
        pageCount={pageCount}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        label="events"
      />
    </div>
  );
}
