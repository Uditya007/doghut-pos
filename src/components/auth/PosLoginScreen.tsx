'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChefHat,
  Delete,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { User } from '@/types';
import { verifyStaffPinLogin } from '@/lib/pos-auth';
import { unlockAudio } from '@/lib/hardware/sound-effects';

interface PosLoginScreenProps {
  users: User[];
  defaultUserId?: string;
  onLoginSuccess: (user: User, rememberTerminal: boolean) => void;
}

export const PosLoginScreen: React.FC<PosLoginScreenProps> = ({
  users,
  defaultUserId,
  onLoginSuccess,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>(
    defaultUserId || users[0]?.id || ''
  );
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(true);
  const [showPinHelp, setShowPinHelp] = useState<boolean>(false);

  const selectedUser = users.find((u) => u.id === selectedUserId) || users[0];

  const attemptLogin = useCallback(
    (candidatePin: string, userIdOverride?: string) => {
      unlockAudio();
      const targetUserId = userIdOverride !== undefined ? userIdOverride : selectedUserId;
      const res = verifyStaffPinLogin(users, targetUserId, candidatePin);
      if (!res.ok || !res.user) {
        setError(res.error || 'Invalid PIN');
        setPin('');
        return;
      }
      setError(null);
      onLoginSuccess(res.user, rememberTerminal);
    },
    [onLoginSuccess, rememberTerminal, selectedUserId, users]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      setError(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          setTimeout(() => attemptLogin(next), 80);
        }
        return next;
      });
    },
    [attemptLogin]
  );

  const handleBackspace = useCallback(() => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setError(null);
    setPin('');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && pin.length === 4) {
        e.preventDefault();
        attemptLogin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attemptLogin, handleBackspace, handleClear, handleDigit, pin]);

  return (
    <div className="min-h-dvh w-full bg-[#f5f0e8] text-[#5c040e] flex flex-col items-center justify-center p-4 sm:p-6 font-sans select-none">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-[#fdfbf7] border border-[#e6d9cc] rounded-[32px] shadow-2xl overflow-hidden">
        {/* Left Brand & Staff Selector */}
        <div className="bg-[#5c040e] text-[#f5f0e8] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="px-3 py-1.5 rounded-2xl bg-[#f5f0e8]/10 border border-[#f5f0e8]/20 inline-flex items-center">
                <img
                  src="/doghut-logo-transparent.png"
                  alt="दोghut"
                  className="h-8 w-auto object-contain"
                />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f0e8]/15 text-[10px] font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                POS Terminal
              </span>
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                दोghut POS Sign In
              </h1>
              <p className="text-xs text-[#f5f0e8]/80 mt-1">
                Select your operator account and enter your 4-digit staff PIN to open billing, orders, and reports.
              </p>
            </div>

            {/* Staff Operator Grid */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#f5f0e8]/70">
                Select Staff Operator
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-1">
                {users.map((u) => {
                  const isSelected = u.id === selectedUser?.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(u.id);
                        setPin('');
                        setError(null);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#f5f0e8] text-[#5c040e] border-[#f5f0e8] shadow-sm'
                          : 'bg-[#f5f0e8]/10 text-[#f5f0e8] border-[#f5f0e8]/15 hover:bg-[#f5f0e8]/20'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                            isSelected ? 'bg-[#5c040e] text-[#f5f0e8]' : 'bg-[#f5f0e8]/20 text-[#f5f0e8]'
                          }`}
                        >
                          {u.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{u.name}</div>
                          <div
                            className={`text-[10px] font-semibold truncate ${
                              isSelected ? 'text-[#7b3a41]' : 'text-[#f5f0e8]/70'
                            }`}
                          >
                            {u.role.replace('_', ' ')}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#5c040e] text-[#f5f0e8] font-bold shrink-0">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#f5f0e8]/15 flex items-center justify-between gap-2 text-[11px] text-[#f5f0e8]/75">
            <span>Kitchen Screen Access</span>
            <Link
              href="/kitchen"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 text-[#f5f0e8] font-bold transition-colors"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Open Kitchen Portal</span>
            </Link>
          </div>
        </div>

        {/* Right PIN Pad */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-[#f6e8ea] border border-[#dcb7bc] flex items-center justify-center">
                  <Lock className="w-4 h-4 text-[#5c040e]" />
                </div>
                <div>
                  <div className="text-xs text-[#8f5b60] font-semibold">Signing in as</div>
                  <div className="text-sm font-extrabold text-[#5c040e] flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>{selectedUser?.name || 'Operator'}</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#f5f0e8] border border-[#e6d9cc] text-[#7b3a41]">
                4-Digit PIN
              </span>
            </div>

            {/* Masked PIN Dots */}
            <div className="py-3 px-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-center gap-4">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full transition-all ${
                      filled
                        ? 'bg-[#5c040e] scale-110 shadow-xs'
                        : 'bg-white border-2 border-[#dcb7bc]'
                    }`}
                  />
                );
              })}
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center">
                {error}
              </div>
            )}

            {/* Numeric Touch Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="py-3.5 rounded-2xl bg-[#f5f0e8] hover:bg-[#efe6da] active:scale-95 border border-[#e6d9cc] text-lg font-black text-[#5c040e] transition-all cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="py-3.5 rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] active:scale-95 border border-[#dcb7bc] text-xs font-extrabold text-[#5c040e] transition-all cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="py-3.5 rounded-2xl bg-[#f5f0e8] hover:bg-[#efe6da] active:scale-95 border border-[#e6d9cc] text-lg font-black text-[#5c040e] transition-all cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace PIN digit"
                className="py-3.5 rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] active:scale-95 border border-[#dcb7bc] text-[#5c040e] flex items-center justify-center transition-all cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={pin.length !== 4}
              onClick={() => attemptLogin(pin)}
              className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-40 text-[#f5f0e8] font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Unlock &amp; Open POS</span>
            </button>
          </div>

          {/* Footer: Keep Signed In + Toggle Default Staff PIN Reference */}
          <div className="space-y-2.5 pt-2 border-t border-[#efe6da]">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#7b3a41] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberTerminal}
                onChange={(e) => setRememberTerminal(e.target.checked)}
                className="w-4 h-4 accent-[#5c040e] rounded"
              />
              <span>Keep me signed in on this terminal</span>
            </label>

            <div>
              <button
                type="button"
                onClick={() => setShowPinHelp((prev) => !prev)}
                className="text-[11px] font-bold text-[#8f5b60] hover:text-[#5c040e] inline-flex items-center gap-1 cursor-pointer"
              >
                {showPinHelp ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPinHelp ? 'Hide Default Staff PINs' : 'View Default Staff PINs'}</span>
              </button>
              {showPinHelp && (
                <div className="mt-2 p-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] grid grid-cols-2 gap-1.5 text-[10px] text-[#5c040e]">
                  {users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between gap-1 bg-white px-2 py-1 rounded-lg border border-[#efe6da]">
                      <span className="truncate font-semibold">{u.name.split(' ')[0]}</span>
                      <span className="font-mono font-black">{u.pin || '1111'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
