'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Building2,
  Users,
  Activity,
  Download,
  Upload,
  Sparkles,
  Save,
  KeyRound,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';

export const SaasAdminModule: React.FC = () => {
  const { tenant, outlets, currentOutletId, users, auditLogs, orders } = useRestroStore();
  const activeOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  const [brandName, setBrandName] = useState(tenant.name);
  const [legalEntity, setLegalEntity] = useState(tenant.legalEntity);
  const [outletName, setOutletName] = useState(activeOutlet.name);
  const [address, setAddress] = useState(activeOutlet.address);
  const [city, setCity] = useState(activeOutlet.city);
  const [stateName, setStateName] = useState(activeOutlet.state);
  const [pincode, setPincode] = useState(activeOutlet.pincode);
  const [phone, setPhone] = useState(activeOutlet.phone);
  const [email, setEmail] = useState(activeOutlet.email);
  const [gstin, setGstin] = useState(activeOutlet.gstin);
  const [fssaiLicense, setFssaiLicense] = useState(activeOutlet.fssaiLicense);
  const [cgstRate, setCgstRate] = useState(String(activeOutlet.taxConfig?.cgstRate ?? 2.5));
  const [sgstRate, setSgstRate] = useState(String(activeOutlet.taxConfig?.sgstRate ?? 2.5));
  const [serviceChargePct, setServiceChargePct] = useState(
    String(activeOutlet.serviceChargePercentage ?? 5)
  );
  const [isServiceChargeEnabled, setIsServiceChargeEnabled] = useState(
    Boolean(activeOutlet.isServiceChargeEnabled)
  );

  // Per-staff editable PIN state
  const [staffEdits, setStaffEdits] = useState<Record<string, { name: string; pin: string }>>({});

  // New Client / Resale Onboarding Wizard fields
  const [showResaleWizard, setShowResaleWizard] = useState(false);
  const [clientBrand, setClientBrand] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientCity, setClientCity] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientGstin, setClientGstin] = useState('');
  const [clientFssai, setClientFssai] = useState('');
  const [clientAdminName, setClientAdminName] = useState('Store Owner');
  const [clientAdminPin, setClientAdminPin] = useState('1234');
  const [clearDemoMenu, setClearDemoMenu] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBrandName(tenant.name);
    setLegalEntity(tenant.legalEntity);
    setOutletName(activeOutlet.name);
    setAddress(activeOutlet.address);
    setCity(activeOutlet.city);
    setStateName(activeOutlet.state);
    setPincode(activeOutlet.pincode);
    setPhone(activeOutlet.phone);
    setEmail(activeOutlet.email);
    setGstin(activeOutlet.gstin);
    setFssaiLicense(activeOutlet.fssaiLicense);
    setCgstRate(String(activeOutlet.taxConfig?.cgstRate ?? 2.5));
    setSgstRate(String(activeOutlet.taxConfig?.sgstRate ?? 2.5));
    setServiceChargePct(String(activeOutlet.serviceChargePercentage ?? 5));
    setIsServiceChargeEnabled(Boolean(activeOutlet.isServiceChargeEnabled));
  }, [tenant, activeOutlet]);

  useEffect(() => {
    const initial: Record<string, { name: string; pin: string }> = {};
    users.forEach((u) => {
      initial[u.id] = { name: u.name, pin: u.pin };
    });
    setStaffEdits(initial);
  }, [users]);

  const handleSaveBusinessProfile = (e: React.FormEvent) => {
    e.preventDefault();
    restroStore.updateBusinessProfile({
      brandName,
      legalEntity,
      outletName,
      address,
      city,
      state: stateName,
      pincode,
      phone,
      email,
      gstin,
      fssaiLicense,
      cgstRate: parseFloat(cgstRate) || 0,
      sgstRate: parseFloat(sgstRate) || 0,
      serviceChargePercentage: parseFloat(serviceChargePct) || 0,
      isServiceChargeEnabled,
    });
    setStatusMessage(`Saved company & receipt settings for ${brandName || tenant.name}.`);
  };

  const handleDownloadBackup = () => {
    const json = restroStore.exportBackupSnapshot();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (tenant.name || 'pos-backup').replace(/[^\w\u0900-\u097F-]+/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${safeName}-POS-Backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusMessage('Downloaded complete POS backup file to your PC.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = restroStore.importBackupSnapshot(text);
      if (result.ok) {
        setStatusMessage(`Restored database cleanly from ${file.name}.`);
      } else {
        setStatusMessage(result.error || 'Could not restore backup.');
      }
    } finally {
      e.target.value = '';
    }
  };

  const handlePrepareNewClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientBrand.trim()) return;
    restroStore.prepareCleanClientDatabase(
      {
        brandName: clientBrand.trim(),
        legalEntity: clientBrand.trim(),
        outletName: clientBrand.trim(),
        address: clientAddress.trim() || 'Main Market Road',
        city: clientCity.trim() || 'New Delhi',
        state: stateName || 'Delhi',
        pincode: pincode || '110001',
        phone: clientPhone.trim() || '+91 98000 00000',
        email: '',
        gstin: clientGstin.trim() || 'UNREGISTERED',
        fssaiLicense: clientFssai.trim() || 'PENDING',
        cgstRate: parseFloat(cgstRate) || 2.5,
        sgstRate: parseFloat(sgstRate) || 2.5,
        serviceChargePercentage: parseFloat(serviceChargePct) || 0,
        isServiceChargeEnabled: false,
      },
      {
        clearMenu: clearDemoMenu,
        clearCustomers: true,
        adminName: clientAdminName.trim() || 'Store Owner',
        adminPin: clientAdminPin.replace(/\D/g, '').slice(0, 4) || '1234',
      }
    );
    setShowResaleWizard(false);
    setStatusMessage(`Prepared clean POS setup for buyer: ${clientBrand.trim()}.`);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Banner */}
      <div className="p-5 sm:p-6 border-b border-[#e6d9cc] bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <ShieldCheck className="w-6 h-6 text-[#5c040e]" />
            <h2 className="text-xl font-bold text-[#5c040e]">Business Setup, White-Label &amp; Settings</h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-semibold border border-[#dcb7bc]">
              Commercial Edition
            </span>
          </div>
          <p className="text-xs text-[#7b3a41] mt-1">
            Customize company branding &amp; bill details for any restaurant, manage staff PINs, or backup/restore PC data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save PC Backup</span>
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore Backup</span>
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setShowResaleWizard((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-bold cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Setup for New Client Company</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {statusMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* New Client Resale / Clean Onboarding Panel */}
        {showResaleWizard && (
          <form
            onSubmit={handlePrepareNewClient}
            className="p-6 rounded-[24px] bg-[#fffdf7] border-2 border-[#5c040e] shadow-md space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#e6d9cc] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#5c040e] flex items-center gap-2">
                  <RotateCcw className="w-4 h-4" />
                  <span>New Client Onboarding (Clear Old Orders &amp; Set Buyer Branding)</span>
                </h3>
                <p className="text-xs text-[#7b3a41] mt-0.5">
                  Use this when installing or selling the POS on another company&apos;s PC so they start with a clean ledger and their own receipt header.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResaleWizard(false)}
                className="text-xs font-bold text-[#7b3a41] hover:text-[#5c040e] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Buyer Restaurant / Company Name *</label>
                <input
                  required
                  value={clientBrand}
                  onChange={(e) => setClientBrand(e.target.value)}
                  placeholder="e.g., Spice Villa Cafe"
                  className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Address</label>
                <input
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Shop address for printed bill"
                  className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">City &amp; Phone</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={clientCity}
                    onChange={(e) => setClientCity(e.target.value)}
                    placeholder="City"
                    className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                  <input
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Phone"
                    className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">GSTIN</label>
                <input
                  value={clientGstin}
                  onChange={(e) => setClientGstin(e.target.value)}
                  placeholder="e.g., 07XXXXX0000X1Z5"
                  className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">FSSAI Reg. No.</label>
                <input
                  value={clientFssai}
                  onChange={(e) => setClientFssai(e.target.value)}
                  placeholder="14-digit FSSAI number"
                  className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Owner Name &amp; 4-Digit PIN</label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={clientAdminName}
                    onChange={(e) => setClientAdminName(e.target.value)}
                    placeholder="Owner"
                    className="col-span-2 px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                  <input
                    value={clientAdminPin}
                    onChange={(e) => setClientAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="1234"
                    className="px-3 py-2 rounded-xl border border-[#e6d9cc] bg-white text-xs font-mono text-center text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#5c040e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearDemoMenu}
                  onChange={(e) => setClearDemoMenu(e.target.checked)}
                  className="rounded border-[#5c040e]"
                />
                <span>Also clear existing menu items so buyer can enter their own menu from scratch</span>
              </label>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-black cursor-pointer shadow-sm"
              >
                Apply &amp; Reset for New Client
              </button>
            </div>
          </form>
        )}

        {/* White-Label Company & Bill Details Form */}
        <form
          onSubmit={handleSaveBusinessProfile}
          className="p-6 rounded-[24px] bg-white border border-[#e6d9cc] shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e6d9cc] pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-[#5c040e]" />
              <div>
                <h3 className="font-bold text-base text-[#5c040e]">Company Profile &amp; Printed Receipt Details</h3>
                <p className="text-[11px] text-[#7b3a41]">
                  Changes apply immediately to thermal bills, KOT headers, POS branding, and tax calculations.
                </p>
              </div>
            </div>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-bold cursor-pointer shadow-xs shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Bill &amp; Company Settings</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Brand Name (Sidebar &amp; Login)</label>
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Name Printed on Bill</label>
              <input
                value={outletName}
                onChange={(e) => setOutletName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Legal Entity Name</label>
              <input
                value={legalEntity}
                onChange={(e) => setLegalEntity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Outlet Street Address (for Bill)</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">FSSAI Registration No.</label>
              <input
                value={fssaiLicense}
                onChange={(e) => setFssaiLicense(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">City / State / Pincode</label>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="px-2.5 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
                <input
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="State"
                  className="px-2.5 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
                <input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="PIN"
                  className="px-2.5 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">CGST % / SGST %</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={cgstRate}
                  onChange={(e) => setCgstRate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={sgstRate}
                  onChange={(e) => setSgstRate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Service Charge %</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={serviceChargePct}
                  onChange={(e) => setServiceChargePct(e.target.value)}
                  className="w-24 px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5c040e] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isServiceChargeEnabled}
                    onChange={(e) => setIsServiceChargeEnabled(e.target.checked)}
                  />
                  <span>Enabled</span>
                </label>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#7b3a41] mb-1">Support Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e6d9cc] bg-[#fdfbf7] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>
          </div>
        </form>

        {/* Staff Operator Passcode Manager */}
        <div className="p-6 rounded-[24px] bg-white border border-[#e6d9cc] shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#e6d9cc] pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#5c040e]" />
              <div>
                <h3 className="font-bold text-base text-[#5c040e]">Staff Accounts &amp; 4-Digit Login PINs</h3>
                <p className="text-[11px] text-[#7b3a41]">Customize operator names and passcodes per installed business</p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#7b3a41]">{orders.length} Orders Stored Locally</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {users.map((u) => {
              const edit = staffEdits[u.id] || { name: u.name, pin: u.pin };
              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-2xl bg-[#f5f0e8]/70 border border-[#e6d9cc] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#5c040e] text-[#f5f0e8]">
                      {u.role.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-[#7b3a41] font-mono">ID: {u.id.slice(-4)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={edit.name}
                      onChange={(e) =>
                        setStaffEdits((prev) => ({
                          ...prev,
                          [u.id]: { ...edit, name: e.target.value },
                        }))
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-xl border border-[#e6d9cc] bg-white text-xs font-semibold text-[#5c040e] outline-none focus:border-[#5c040e]"
                    />
                    <input
                      value={edit.pin}
                      onChange={(e) =>
                        setStaffEdits((prev) => ({
                          ...prev,
                          [u.id]: { ...edit, pin: e.target.value.replace(/\D/g, '').slice(0, 4) },
                        }))
                      }
                      maxLength={4}
                      placeholder="PIN"
                      className="px-2.5 py-1.5 rounded-xl border border-[#e6d9cc] bg-white text-xs font-mono font-bold text-center text-[#5c040e] outline-none focus:border-[#5c040e]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      restroStore.updateStaffCredentials(u.id, edit);
                      setStatusMessage(`Updated login credentials for ${edit.name}.`);
                    }}
                    className="w-full py-1.5 rounded-xl bg-white hover:bg-[#f6e8ea] border border-[#dcb7bc] text-[11px] font-bold text-[#5c040e] cursor-pointer"
                  >
                    Save Operator
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary Quotas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-[#e6d9cc]">
            <div className="text-xs text-[#7b3a41] font-medium">Licensed Outlets</div>
            <div className="text-2xl font-bold text-[#5c040e] mt-1">
              {outlets.length} / {tenant.maxOutlets} Used
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">
              {activeOutlet?.city ? `${activeOutlet.name} • ${activeOutlet.city}` : 'Active Outlet'}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-[#e6d9cc]">
            <div className="text-xs text-[#7b3a41] font-medium">Staff User Seats</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">
              {users.length} / {tenant.maxStaff} Active
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">Role-based granular access configured</div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-[#e6d9cc]">
            <div className="text-xs text-[#7b3a41] font-medium">Local PC Data &amp; Resilience</div>
            <div className="text-2xl font-bold text-blue-600 mt-1 flex items-center gap-1.5">
              <Users className="w-5 h-5" />
              <span>Standalone Ready</span>
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">Offline localStorage + IndexedDB + PC JSON backup</div>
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
                      {new Date(log.timestamp).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="p-3.5 font-bold text-[#5c040e] font-mono text-[11px]">{log.action}</td>
                    <td className="p-3.5 text-[#7b3a41]">{log.userName}</td>
                    <td className="p-3.5 text-[#5c040e] font-semibold">
                      {log.entity} #{log.entityId.slice(-4)}
                    </td>
                    <td className="p-3.5 text-[#7b3a41]">{log.details}</td>
                    <td className="p-3.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          log.severity === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-600 border border-rose-200'
                            : log.severity === 'WARN'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-[#efe6da] text-[#7b3a41]'
                        }`}
                      >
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
