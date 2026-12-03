import { getDashboardUser } from "@/utils/dashboardAuth";
import { SectionHeading } from "@/components/root/SectionHeading";
import { listAuditLogs } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };

export default async function AuditPage() {
    await getDashboardUser(["ADMIN"]);
    const logs = await listAuditLogs(50);

    return (
        <div className="space-y-6">
            <SectionHeading
                eyebrow="Administration"
                title="Audit log"
                description="Sensitive changes — role changes, deletions and settings updates — with the administrator responsible."
            />
            <div className="overflow-x-auto border border-border bg-card">
                <table className="w-full text-left text-sm">
                    <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                            <th className="px-4 py-3">When</th>
                            <th className="px-4 py-3">Action</th>
                            <th className="px-4 py-3">Details</th>
                            <th className="px-4 py-3">By</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {logs.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="px-4 py-12 text-center text-muted-foreground">
                                    No sensitive changes recorded yet.
                                </td>
                            </tr>
                        ) : (
                            logs.map((log) => (
                                <tr key={log.id}>
                                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                        {new Date(log.timestamp).toLocaleString("en-US", {
                                            month: "short",
                                            day: "numeric",
                                            year: "numeric",
                                            hour: "numeric",
                                            minute: "2-digit",
                                        })}
                                    </td>
                                    <td className="px-4 py-3 font-medium">{log.actionType}</td>
                                    <td className="max-w-md px-4 py-3 text-muted-foreground">
                                        {log.details}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                        {`${log.actionBy.firstName} ${log.actionBy.lastName}`.trim()}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
