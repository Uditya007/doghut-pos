import React, { Suspense } from 'react';
import CustomerTableOrderClient from '@/components/customer/CustomerTableOrderClient';

export function generateStaticParams() {
  return [
    { tableId: 'T-1' },
    { tableId: 'T-2' },
    { tableId: 'T-3' },
    { tableId: 'T-4' },
    { tableId: 'T-5' },
    { tableId: 'T-6' },
    { tableId: 'T-7' },
    { tableId: 'T-8' },
    { tableId: 'T-9' },
    { tableId: 'T-10' },
    { tableId: 'T1' },
    { tableId: 'T2' },
    { tableId: 'T3' },
    { tableId: 'T4' },
    { tableId: 'T5' },
    { tableId: 'T6' },
    { tableId: 'T7' },
    { tableId: 'T8' },
    { tableId: 'T9' },
    { tableId: 'T10' },
  ];
}

interface PageProps {
  params: Promise<{ tableId: string }>;
}

async function TableOrderAsyncWrapper({ params }: PageProps) {
  const { tableId } = await params;
  return <CustomerTableOrderClient tableId={tableId} />;
}

export default function CustomerTableOrderPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f5f9] flex items-center justify-center text-xs text-[#64748b]">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-[#ea580c] border-t-transparent animate-spin" />
            <span>Loading Table Menu...</span>
          </div>
        </div>
      }
    >
      <TableOrderAsyncWrapper params={params} />
    </Suspense>
  );
}
