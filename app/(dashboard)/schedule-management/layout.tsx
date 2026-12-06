"use client";

// Schedule Management is admin-only (same guard as the /admin/* pages).
import AdminLayout from "../admin/layout";

export default function ScheduleManagementLayout({ children }: { children: React.ReactNode }) {
    return <AdminLayout>{children}</AdminLayout>;
}
