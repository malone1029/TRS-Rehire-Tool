import React, { useMemo, useState } from 'react'
import { format, addDays, isAfter, isBefore } from 'date-fns'
import { Download, FileText, Calculator, AlertTriangle, Info } from 'lucide-react'

function toDate(val?: string): Date | null {
  if (!val) return null
  const d = new Date(val as string)
  return isNaN(d.getTime()) ? null : d
}

function startOfNextSchoolYear(d: Date): Date {
  const y = d.getFullYear()
  const month = d.getMonth() // 0=Jan
  const nextYear = month >= 6 ? y + 1 : y
  return new Date(nextYear, 6, 1) // Jul 1
}

function maxDate(dates: (Date | null)[]): Date | null {
  const valid = dates.filter(Boolean) as Date[]
  if (!valid.length) return null
  return valid.reduce((a, b) => (isAfter(a, b) ? a : b))
}

function annuitantDate(opts: { method: 'check' | 'eft' | 'unknown', checkCashedDate?: Date | null, eftDepositDate?: Date | null }): Date | null {
  const { method, checkCashedDate, eftDepositDate } = opts
  if (method === 'check') return checkCashedDate ?? null
  if (method === 'eft') return eftDepositDate ? addDays(eftDepositDate, 10) : null
  const a = checkCashedDate ?? null
  const b = eftDepositDate ? addDays(eftDepositDate, 10) : null
  if (a && b) return isBefore(a, b) ? a : b
  return a || b || null
}

function human(d: Date | null) {
  return d ? format(d, 'MMM d, yyyy') : '—'
}

function allowedLimitsForSchoolYear(startJul1: Date) {
  if (startJul1 >= new Date(2026, 6, 1)) {
    return { days: 100, hours: 500 }
  }
  return { days: 120, hours: 600 }
}

export default function App() {
  const [name, setName] = useState('')
  const [retirementDate, setRetirementDate] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'check' | 'eft' | 'unknown'>('eft')
  const [checkCashed, setCheckCashed] = useState('')
  const [eftDeposit, setEftDeposit] = useState('')
  const [sameEmployer, setSameEmployer] = useState('yes')
  const [notes, setNotes] = useState('')

  const [targetYearStart, setTargetYearStart] = useState('')
  const [workedDays, setWorkedDays] = useState('0')
  const [workedHours, setWorkedHours] = useState('0')

  const retirement = toDate(retirementDate)
  const separation30 = retirement ? addDays(retirement, 30) : null
  const annuitant = useMemo(() => annuitantDate({
    method: paymentMethod,
    checkCashedDate: toDate(checkCashed),
    eftDepositDate: toDate(eftDeposit),
  }), [paymentMethod, checkCashed, eftDeposit])

  const schoolYearBarrier = retirement ? startOfNextSchoolYear(retirement) : null
  const earliestRehire = maxDate([separation30, annuitant, schoolYearBarrier])

  const targetStart = targetYearStart ? toDate(targetYearStart) : (schoolYearBarrier || null)
  const limits = targetStart ? allowedLimitsForSchoolYear(targetStart) : { days: 0, hours: 0 }
  const usedDays = Number(workedDays || 0)
  const usedHours = Number(workedHours || 0)
  const remainingDays = Math.max(0, limits.days - usedDays)
  const remainingHours = Math.max(0, limits.hours - usedHours)

  const riskFlags: string[] = []
  if (retirement && earliestRehire && isBefore(earliestRehire, retirement)) {
    riskFlags.push('Earliest rehire date cannot precede retirement date.')
  }
  if (sameEmployer === 'yes' && separation30 && retirement && isBefore(separation30, retirement)) {
    riskFlags.push('30-day separation rule input appears inconsistent.')
  }
  if (usedDays > limits.days || usedHours > limits.hours) {
    riskFlags.push('Post-retirement work limits exceeded — annuity at risk.')
  }

  function downloadJSON() {
    const payload = {
      name,
      retirementDate,
      paymentMethod,
      checkCashed,
      eftDeposit,
      sameEmployer,
      derived: {
        separation30: separation30?.toISOString(),
        annuitantDate: annuitant?.toISOString(),
        schoolYearBarrier: schoolYearBarrier?.toISOString(),
        earliestRehire: earliestRehire?.toISOString(),
      },
      tracking: {
        targetYearStart,
        limits,
        workedDays: usedDays,
        workedHours: usedHours,
        remainingDays,
        remainingHours,
      },
      notes,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `TRS-rehire-${name || 'candidate'}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen p-6 bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold tracking-tight">TRS Rehire Assistant</h1>
          <div className="flex gap-2">
            <button onClick={downloadJSON} className="gap-2 inline-flex items-center px-3 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800">
              <Download size={16}/> <span>Export</span>
            </button>
            <button onClick={() => window.print()} className="gap-2 inline-flex items-center px-3 py-2 rounded-lg border bg-white hover:bg-slate-50">
              <FileText size={16}/> <span>Print</span>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl border bg-white shadow-sm">
            <div className="p-5 border-b">
              <h2 className="text-lg font-semibold">Candidate & Retirement Details</h2>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="name" className="text-sm font-medium">Candidate Name</label>
                  <input id="name" className="mt-1 w-full rounded-lg border px-3 py-2" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g., Jane Smith"/>
                </div>
                <div>
                  <label htmlFor="ret" className="text-sm font-medium">Retirement Date</label>
                  <input id="ret" type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={retirementDate} onChange={e=>setRetirementDate(e.target.value)} />
                </div>
                <div>
                  <label className="text-sm font-medium">First Pension Payment Method</label>
                  <select className="mt-1 w-full rounded-lg border px-3 py-2" value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as any)}>
                    <option value="eft">EFT (Direct Deposit)</option>
                    <option value="check">Paper Check</option>
                    <option value="unknown">Not Sure / Either</option>
                  </select>
                </div>
                {paymentMethod !== 'eft' && (
                  <div>
                    <label htmlFor="check" className="text-sm font-medium">Check Cashed/Cleared Date</label>
                    <input id="check" type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={checkCashed} onChange={e=>setCheckCashed(e.target.value)} />
                  </div>
                )}
                {paymentMethod !== 'check' && (
                  <div>
                    <label htmlFor="eft" className="text-sm font-medium">First EFT Deposit Date</label>
                    <input id="eft" type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={eftDeposit} onChange={e=>setEftDeposit(e.target.value)} />
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium">Same Employer (NIA) Return?</label>
                  <select className="mt-1 w-full rounded-lg border px-3 py-2" value={sameEmployer} onChange={e=>setSameEmployer(e.target.value)}>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border p-4 bg-white/60">
                <div className="flex items-center gap-2 mb-2 text-slate-700"><Calculator size={18}/> Calculated Milestones</div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-slate-50 border">
                    <div className="text-slate-500">30-Day Separation (same employer)</div>
                    <div className="font-medium">{human(separation30)}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border">
                    <div className="text-slate-500">Annuitant Status Date</div>
                    <div className="font-medium">{human(annuitant)}</div>
                    <div className="text-xs text-slate-500 mt-1">TRS: check cashed, or 10 days after first EFT deposit.</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border">
                    <div className="text-slate-500">Next School Year Opens</div>
                    <div className="font-medium">{human(schoolYearBarrier)}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-emerald-700">Earliest Eligible Rehire Date</div>
                    <div className="font-semibold text-emerald-900">{human(earliestRehire)}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-2 flex items-start gap-2"><Info size={14}/> The earliest rehire date is the latest of: 30-day separation (same employer), annuitant status, and the first day of the next school year (Jul 1).</p>
              </div>

              <div>
                <label htmlFor="notes" className="text-sm font-medium">Internal Notes</label>
                <textarea id="notes" rows={4} className="mt-1 w-full rounded-lg border px-3 py-2" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Any context, attachments logged elsewhere, etc."/>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-white shadow-sm">
            <div className="p-5 border-b">
              <h2 className="text-lg font-semibold">Post‑Retirement Limits Tracker</h2>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid gap-3">
                <div>
                  <label className="text-sm font-medium">School Year Start (Jul 1)</label>
                  <input type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={targetYearStart} onChange={e=>setTargetYearStart(e.target.value)} />
                  <p className="text-xs text-slate-500 mt-1">Example: 2025-07-01. Limits change on 2026-07-01.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Worked Days</label>
                    <input type="number" min={0} className="mt-1 w-full rounded-lg border px-3 py-2" value={workedDays} onChange={e=>setWorkedDays(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Worked Hours</label>
                    <input type="number" min={0} className="mt-1 w-full rounded-lg border px-3 py-2" value={workedHours} onChange={e=>setWorkedHours(e.target.value)} />
                  </div>
                </div>
                <div className="rounded-lg border p-3 bg-slate-50">
                  <div className="text-sm">Allowed this School Year: <span className="font-medium">{limits.days} days / {limits.hours} hours</span></div>
                  <div className="text-sm">Remaining: <span className="font-semibold">{remainingDays} days / {remainingHours} hours</span></div>
                  <p className="text-xs text-slate-500 mt-1">Tip: A full day (≥5 hours) counts as 5 hours under TRS rounding guidance. Track both to stay safe.</p>
                </div>
                {riskFlags.length > 0 && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-800 text-sm">
                    <div className="flex items-center gap-2 font-medium mb-1"><AlertTriangle size={16}/> Attention</div>
                    <ul className="list-disc pl-5 space-y-1">
                      {riskFlags.map((r, i)=> <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                )}
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <div className="font-medium">References</div>
                <ul className="list-disc pl-5">
                  <li>TRS Guide, Chapter 11: Applying & Receiving Retirement Benefits (first payment timing)</li>
                  <li>TRS Guide, Chapter 12: Post‑Retirement Matters (annuitant definition; 120/600 then 100/500 limits)</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border bg-white shadow-sm mt-6">
          <div className="p-5 border-b">
            <h2 className="text-lg font-semibold">Rehire Summary (Printable)</h2>
          </div>
          <div className="p-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div className="p-3 rounded-lg bg-white border">
                <div className="text-slate-500">Candidate</div>
                <div className="font-medium">{name || '—'}</div>
              </div>
              <div className="p-3 rounded-lg bg-white border">
                <div className="text-slate-500">Retirement Date</div>
                <div className="font-medium">{human(retirement)}</div>
              </div>
              <div className="p-3 rounded-lg bg-white border">
                <div className="text-slate-500">Annuitant Status</div>
                <div className="font-medium">{human(annuitant)}</div>
              </div>
              <div className="p-3 rounded-lg bg-white border">
                <div className="text-slate-500">Earliest Rehire Date</div>
                <div className="font-semibold">{human(earliestRehire)}</div>
              </div>
            </div>
            <div className="mt-3 text-xs text-slate-500">This summary is for planning only. Verify dates against TRS correspondence before issuing offers.</div>
          </div>
        </div>
      </div>
    </div>
  )
}