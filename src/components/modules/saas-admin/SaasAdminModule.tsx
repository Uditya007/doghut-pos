'use client';

import React from 'react';
import { 
  ShieldCheck, 
  Building2, 
  CreditCard, 
  Users, 
  Activity, 
  Server, 
  FileText,
  CheckCircle2,
  Lock
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';

export const SaasAdminModule: React.FC = () => {
  const { tenant, outlets, users, auditLogs } = useRestroStore();

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Banner */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-[#5c040e]" />
          <h2 className="text-xl font-bold text-[#5c040e]">SaaS Platform Administration</h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-semibold border border-[#dcb7bc]">
            Tenant Control Center
          </span>
        </div>
        <p className="text-xs text-[#7b3a41] mt-1">
          Subscription limits, multi-tenant isolation, audit security trails & outlet entitlements
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Tenant Profile & Subscription Card */}
        <div className="p-6 rounded-[24px] bg-white border border-[#e6d9cc] shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e6d9cc] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg text-[#5c040e]">{tenant.name}</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs border border-emerald-200">
                  {tenant.plan} PLAN ({tenant.planStatus})
                </span>
              </div>
              <div className="text-xs text-[#7b3a41] mt-1">
                Legal Entity: {tenant.legalEntity} • GSTIN: {tenant.gstin}
              </div>
            </div>

            <div className="flex gap-2">
              <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-[#7b3a41]">
                Billing Cycle: Annual Pre-Paid
              </span>
            </div>
          </div>

          {/* Limits and Quotas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
              <div className="text-xs text-[#7b3a41] font-medium">Licensed Outlets</div>
              <div className="text-2xl font-bold text-[#5c040e] mt-1">
                {outlets.length} / {tenant.maxOutlets} Used
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">
                {outlets[0]?.city ? `${outlets[0].name} • ${outlets[0].city}` : 'Jamia Nagar, New Delhi active'}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
              <div className="text-xs text-[#7b3a41] font-medium">Staff User Seats</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">
                {users.length} / {tenant.maxStaff} Active
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">Role-based granular access configured</div>
            </div>

            <div className="p-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
              <div className="text-xs text-[#7b3a41] font-medium">System Uptime & SLA</div>
              <div className="text-2xl font-bold text-blue-600 mt-1">
                99.98%
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">High availability multi-region cluster</div>
            </div>
          </div>
        </div>

        {/* Audit Log Security Trail */}
        <div className="rounded-[24px] border border-[#e6d9cc] bg-white shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#e6d9cc] bg-[#f5f0e8] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#5c040e]" />
              <h3 className="font-bold text-sm text-[#5c040e]">Immutable Security Audit Logs</h3>
            </div>
            <span className="text-xs text-[#7b3a41]">{auditLogs.length} logged events</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#e6d9cc] bg-[#f5f0e8] text-[#7b3a41] font-semibold text-[11px]">
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Operator</th>
                  <th className="p-3.5">Entity / Target</th>
                  <th className="p-3.5">Audit Details</th>
                  <th className="p-3.5 text-center">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6d9cc]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#f5f0e8] transition-colors">
                    <td className="p-3.5 text-[#7b3a41] font-mono text-[11px]">
                      {new Date(log.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                    <td className="p-3.5 font-bold text-[#5c040e] font-mono text-[11px]">{log.action}</td>
                    <td className="p-3.5 text-[#7b3a41]">{log.userName}</td>
                    <td className="p-3.5 text-[#5c040e] font-semibold">{log.entity} #{log.entityId.slice(-4)}</td>
                    <td className="p-3.5 text-[#7b3a41]">{log.details}</td>
                    <td className="p-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.severity === 'CRITICAL'
                          ? 'bg-rose-50 text-rose-600 border border-rose-200'
                          : log.severity === 'WARN'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-[#efe6da] text-[#7b3a41]'
                      }`}>
                        {log.severity}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
