import { useState, useEffect, useMemo } from 'react';
import { BellRing, Clock, Lock, Settings2 } from 'lucide-react';
import Button from '../../components/ui/Button';

const STORAGE_KEY = 'jss_pos_shift_end_time';
const DEFAULT_SHIFT_END = '18:00';

const formatLkr = (n) =>
    new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(Number(n) || 0);

export default function RegisterCloseReminderBanner({ session, onCloseRegister, compact = false }) {
    const [shiftEndTime, setShiftEndTime] = useState(() => {
        try {
            return localStorage.getItem(STORAGE_KEY) || DEFAULT_SHIFT_END;
        } catch {
            return DEFAULT_SHIFT_END;
        }
    });
    const [editingTime, setEditingTime] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());

    // Re-evaluate every 60 seconds so shift-end reminder triggers automatically on time
    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 60_000);
        return () => clearInterval(timer);
    }, []);

    const handleTimeChange = (val) => {
        setShiftEndTime(val);
        try {
            localStorage.setItem(STORAGE_KEY, val);
        } catch { /* ignore storage errors */ }
    };

    const status = useMemo(() => {
        if (!session || session.status !== 'open') return null;

        const now = new Date(nowMs);
        const opened = session.openedAt ? new Date(session.openedAt) : now;
        const hoursOpen = (now.getTime() - opened.getTime()) / (1000 * 60 * 60);
        const openedPrevDay =
            opened.getFullYear() < now.getFullYear() ||
            opened.getMonth() < now.getMonth() ||
            opened.getDate() < now.getDate();

        const [endH, endM] = (shiftEndTime || DEFAULT_SHIFT_END).split(':').map((v) => Number(v) || 0);
        const shiftEndToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endH, endM, 0);
        const pastShiftEnd = now >= shiftEndToday;
        const within30Mins = !pastShiftEnd && (shiftEndToday.getTime() - now.getTime()) <= 30 * 60 * 1000;

        const isUrgent = openedPrevDay || hoursOpen >= 8 || pastShiftEnd;
        const expected = (session.openingBalance || 0) + (session.cashSales || 0) - (session.cashExpenses || 0);

        let reason = `Active register open since ${opened.toLocaleTimeString('en-LK', { hour: '2-digit', minute: '2-digit' })}`;
        if (openedPrevDay) {
            reason = `Overdue register from ${opened.toLocaleDateString('en-LK', { month: 'short', day: 'numeric' })} — please close & reconcile now.`;
        } else if (pastShiftEnd) {
            reason = `Shift closing time (${shiftEndTime}) reached — time to count drawer cash and close your register.`;
        } else if (hoursOpen >= 8) {
            reason = `Register has been open for ${hoursOpen.toFixed(1)} hours — remember to close at shift end.`;
        } else if (within30Mins) {
            reason = `Shift closing time (${shiftEndTime}) is approaching — prepare cash drawer handover.`;
        }

        return { isUrgent, within30Mins, expected, reason, hoursOpen };
    }, [session, nowMs, shiftEndTime]);

    if (!status) return null;

    const { isUrgent, within30Mins, expected, reason } = status;

    return (
        <div
            className={`rounded-xl border px-4 ${compact ? 'py-2' : 'py-3'} flex flex-wrap items-center justify-between gap-3 transition-colors ${
                isUrgent
                    ? 'bg-amber-50 border-amber-300 text-amber-950 shadow-xs'
                    : within30Mins
                        ? 'bg-orange-50/80 border-orange-200 text-orange-950'
                        : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            }`}
        >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <div
                    className={`p-2 rounded-lg shrink-0 ${
                        isUrgent
                            ? 'bg-amber-500 text-white animate-pulse'
                            : within30Mins
                                ? 'bg-orange-500 text-white'
                                : 'bg-emerald-600 text-white'
                    }`}
                >
                    {isUrgent || within30Mins ? <BellRing size={16} /> : <Clock size={16} />}
                </div>
                <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold leading-snug">
                        {isUrgent ? 'Register Close Reminder' : 'Your Cash Register is Open'}
                    </p>
                    <p className="text-xs opacity-90 mt-0.5">
                        {reason}{' '}
                        <span className="font-semibold tabular-nums">
                            · Expected Drawer: {formatLkr(expected)}
                        </span>
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {editingTime ? (
                    <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs">
                        <span className="text-gray-500 font-medium">Remind at:</span>
                        <input
                            type="time"
                            value={shiftEndTime}
                            onChange={(e) => handleTimeChange(e.target.value)}
                            className="font-semibold text-gray-800 focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={() => setEditingTime(false)}
                            className="text-indigo-600 font-semibold hover:underline ml-1"
                        >
                            Done
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setEditingTime(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-black/10 text-[11px] font-semibold text-gray-700 transition-colors"
                        title="Configure daily shift-end reminder time"
                    >
                        <Settings2 size={12} /> Shift End: {shiftEndTime}
                    </button>
                )}

                <Button
                    type="button"
                    size="sm"
                    variant={isUrgent ? 'primary' : 'outline'}
                    className={isUrgent ? 'bg-amber-600 hover:bg-amber-700 text-white h-8 px-3 text-xs' : 'bg-white h-8 px-3 text-xs font-semibold border-emerald-300 text-emerald-800 hover:bg-emerald-50'}
                    onClick={onCloseRegister}
                >
                    <Lock size={13} className="mr-1.5" /> Close Register
                </Button>
            </div>
        </div>
    );
}
