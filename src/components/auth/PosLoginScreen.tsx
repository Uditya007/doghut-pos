'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  brandName?: string;
  onLoginSuccess: (user: User, rememberTerminal: boolean) => void;
}

export const PosLoginScreen: React.FC<PosLoginScreenProps> = ({
  users,
  defaultUserId,
  brandName = 'दोghut',
  onLoginSuccess,
}) => {
  const isCustomBrand = Boolean(brandName && brandName.trim() !== 'दोghut');
  const [selectedUserId, setSelectedUserId] = useState<string>(
    defaultUserId || users[0]?.id || ''
  );
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(true);
  const [showPinHelp, setShowPinHelp] = useState<boolean>(false);
  const nativeInputRef = useRef<HTMLInputElement | null>(null);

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

  const handlePinStringChange = useCallback(
    (rawValue: string) => {
      const digitsOnly = rawValue.replace(/\D/g, '').slice(0, 4);
      setError(null);
      setPin(digitsOnly);
      if (digitsOnly.length === 4) {
        setTimeout(() => attemptLogin(digitsOnly), 80);
      }
    },
    [attemptLogin]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      unlockAudio();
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
      if (document.activeElement === nativeInputRef.current) return;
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
    <div className="min-h-dvh w-full bg-[#f5f0e8] text-[#5c040e] flex flex-col items-center justify-start md:justify-center p-2.5 sm:p-4 md:p-6 overflow-y-auto font-sans select-none">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-[#fdfbf7] border border-[#e6d9cc] rounded-[26px] sm:rounded-[32px] shadow-xl md:shadow-2xl overflow-hidden my-auto">
        {/* Compact Mobile Header + Staff Horizontal Strip (< md) & Full Desktop Left Panel (md+) */}
        <div className="bg-[#5c040e] text-[#f5f0e8] p-4 sm:p-6 md:p-8 flex flex-col justify-between gap-3 md:gap-6">
          <div className="space-y-3 md:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="px-2.5 py-1 md:px-3 md:py-1.5 rounded-2xl bg-[#f5f0e8]/10 border border-[#f5f0e8]/20 inline-flex items-center">
                {isCustomBrand ? (
                  <span className="text-sm font-black tracking-tight text-[#f5f0e8] px-1">
                    {brandName}
                  </span>
                ) : (
                  <img
                    src="/doghut-logo-transparent.png"
                    alt="दोghut"
                    className="h-6 md:h-8 w-auto object-contain"
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/kitchen"
                  className="md:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f0e8]/15 text-[#f5f0e8] text-[11px] font-bold"
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  <span>Kitchen</span>
                </Link>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f0e8]/15 text-[10px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  POS
                </span>
              </div>
            </div>

            <div className="hidden md:block">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {brandName} POS Sign In
              </h1>
              <p className="text-xs text-[#f5f0e8]/80 mt-1">
                Select your operator account and enter your 4-digit staff PIN to open billing, orders, and reports.
              </p>
            </div>

            {/* Mobile Horizontal Operator Pills (compact so PIN pad stays above the fold) */}
            <div className="md:hidden space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#f5f0e8]/75">
                Tap Staff Account
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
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
                      className={`px-3 py-1.5 rounded-full border text-left whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer touch-manipulation ${
                        isSelected
                          ? 'bg-[#f5f0e8] text-[#5c040e] border-[#f5f0e8] font-extrabold shadow-xs'
                          : 'bg-[#f5f0e8]/10 text-[#f5f0e8] border-[#f5f0e8]/20 font-semibold'
                      }`}
                    >
                      <span className="text-xs">{u.name.split(' ')[0]}</span>
                      <span
                        className={`text-[9px] uppercase ${
                          isSelected ? 'text-[#7b3a41]' : 'text-[#f5f0e8]/70'
                        }`}
                      >
                        ({u.role.split('_')[0]})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Full Staff Operator List */}
            <div className="hidden md:block space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#f5f0e8]/70">
                Select Staff Operator
              </div>
              <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-1">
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

          <div className="hidden md:flex pt-3 border-t border-[#f5f0e8]/15 items-center justify-between gap-2 text-[11px] text-[#f5f0e8]/75">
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

        {/* Right / Main PIN Pad (Immediately visible on mobile above the fold) */}
        <div className="p-4 sm:p-6 md:p-8 flex flex-col justify-between gap-3.5 sm:gap-5">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-[#f6e8ea] border border-[#dcb7bc] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#5c040e]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#8f5b60] font-semibold leading-none">
                    Signing in as
                  </div>
                  <div className="text-sm font-extrabold text-[#5c040e] flex items-center gap-1 mt-0.5 truncate">
                    <UserIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{selectedUser?.name || 'Operator'}</span>
                  </div>
                </div>
              </div>

              {/* Optional direct mobile numeric keyboard input */}
              <input
                ref={nativeInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pin}
                onChange={(e) => handlePinStringChange(e.target.value)}
                placeholder="PIN"
                aria-label="Enter 4-digit PIN"
                className="w-20 px-2.5 py-1.5 rounded-xl bg-[#f5f0e8] border border-[#dcb7bc] text-center text-sm font-bold text-[#5c040e] tracking-widest outline-none focus:border-[#5c040e]"
              />
            </div>

            {/* Masked PIN Dots */}
            <div
              onClick={() => nativeInputRef.current?.focus()}
              className="py-2.5 sm:py-3 px-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-center gap-4 cursor-text"
            >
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
              <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center">
                {error}
              </div>
            )}

            {/* Numeric Touch Keypad */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="py-3 sm:py-3.5 min-h-[48px] rounded-2xl bg-[#f5f0e8] hover:bg-[#efe6da] active:scale-95 border border-[#e6d9cc] text-lg font-black text-[#5c040e] transition-all cursor-pointer touch-manipulation"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="py-3 sm:py-3.5 min-h-[48px] rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] active:scale-95 border border-[#dcb7bc] text-xs font-extrabold text-[#5c040e] transition-all cursor-pointer touch-manipulation"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="py-3 sm:py-3.5 min-h-[48px] rounded-2xl bg-[#f5f0e8] hover:bg-[#efe6da] active:scale-95 border border-[#e6d9cc] text-lg font-black text-[#5c040e] transition-all cursor-pointer touch-manipulation"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace PIN digit"
                className="py-3 sm:py-3.5 min-h-[48px] rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] active:scale-95 border border-[#dcb7bc] text-[#5c040e] flex items-center justify-center transition-all cursor-pointer touch-manipulation"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={pin.length !== 4}
              onClick={() => attemptLogin(pin)}
              className="w-full py-3 sm:py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-40 text-[#f5f0e8] font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
            >
              <KeyRound className="w-4 h-4" />
              <span>Unlock &amp; Open POS</span>
            </button>
          </div>

          {/* Footer: Keep Signed In + Toggle Default Staff PIN Reference */}
          <div className="space-y-2 pt-2 border-t border-[#efe6da]">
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
                className="text-[11px] font-bold text-[#8f5b60] hover:text-[#5c040e] inline-flex items-center gap-1 cursor-pointer touch-manipulation"
              >
                {showPinHelp ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPinHelp ? 'Hide Default Staff PINs' : 'View Default Staff PINs'}</span>
              </button>
              {showPinHelp && (
                <div className="mt-2 p-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] grid grid-cols-2 gap-1.5 text-[10px] text-[#5c040e]">
                  {users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between gap-1 bg-white px-2 py-1 rounded-lg border border-[#efe6da]">
                      <span className="truncate font-semibold">{u.name.split(' ')[0]}</span>
                      <span className="font-mono font-black">{u.pin || '1234'}</span>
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
