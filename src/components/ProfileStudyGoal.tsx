import { useState, type FormEvent } from 'react'
import { Check, Minus, Plus, Sparkles, Target } from 'lucide-react'
import { cent, type Library, type StudyGoal } from '../services/cent'
import { useRemote } from './CentUI'
import { CommerceLoading } from './CommerceUI'
import { Button, Notice } from './UI'

const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const fa = (value: number) => value.toLocaleString('fa-IR')
const dayMs = 86_400_000

export function ProfileStudyGoal({ library }: { library: Library | null }) {
  const remote = useRemote(cent.studyGoal)
  if (remote.busy || remote.error || !remote.data) return <section className="student-profile-panel" aria-label="هدف مطالعه"><h2>هدف مطالعه</h2><CommerceLoading {...remote} retry={remote.reload}/></section>
  return <StudyGoalForm initial={remote.data} library={library}/>
}

function StudyGoalForm({ initial, library }: { initial: StudyGoal; library: Library | null }) {
  const [todayDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' }))
  const [goal, setGoal] = useState(() => ({ daily: initial.dailyPages, days: initial.studyDays,
    exam: initial.examDate && initial.examDate > todayDate ? String(Math.ceil((Date.parse(initial.examDate) - Date.parse(todayDate)) / dayMs)) : '' }))
  const [status, setStatus] = useState<'saved' | 'error' | null>(null)
  const [busy, setBusy] = useState(false)
  const change = (next: typeof goal) => { setGoal(next); setStatus(null) }
  const progress = new Map(library?.progress.map(item => [item.documentId, item.furthestPage]))
  const seen = new Set<string>()
  const remaining = library?.documents.reduce((total, document) => {
    if (seen.has(document.id) || document.published === false || document.pageCount <= 0 ||
      !library.readableTrainingIds.includes(document.trainingId) ||
      (library.readableDocumentIds && !library.readableDocumentIds.includes(document.id))) return total
    seen.add(document.id)
    return total + Math.max(0, document.pageCount - Math.max(0, progress.get(document.id) ?? 0))
  }, 0) ?? 0
  // Count the actual selected weekdays in the remaining calendar days, including today.
  const today = (new Date(todayDate).getUTCDay() + 1) % 7
  const examDays = Number(goal.exam)
  const studyDays = Number.isInteger(examDays) && examDays > 0 && examDays <= 730
    ? Array.from({ length: examDays }, (_, index) => (today + index) % 7).filter(day => goal.days.includes(day)).length : 0
  const suggested = studyDays && remaining ? Math.ceil(remaining / studyDays) : null

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setStatus(null)
    try {
      await cent.saveStudyGoal({ dailyPages: goal.daily, studyDays: goal.days,
        examDate: examDays > 0 ? new Date(Date.parse(todayDate) + examDays * dayMs).toISOString().slice(0, 10) : null })
      setStatus('saved')
    } catch { setStatus('error') }
    finally { setBusy(false) }
  }

  return <section className="student-profile-panel profile-goal" aria-labelledby="profile-goal-title">
    <header className="student-profile-section-heading">
      <span className="student-profile-icon"><Target size={23} aria-hidden="true"/></span>
      <div><h2 id="profile-goal-title">هدف مطالعه</h2><p className="student-profile-subtitle">با قدم‌های کوچک و پیوسته، برای آزمون آماده شو.</p></div>
    </header>
    <form onSubmit={save} className="profile-goal-form" aria-busy={busy}>
      <fieldset className="profile-goal-controls" aria-label="تنظیمات هدف مطالعه" disabled={busy}>
      <fieldset><legend>هر روز چند صفحه؟</legend>
        <div className="profile-goal-chips">
          {[5, 10, 15, 20].map(daily => <button key={daily} type="button" className="profile-goal-chip" aria-pressed={goal.daily === daily} onClick={() => change({ ...goal, daily })}>{fa(daily)}</button>)}
          <div className="profile-goal-stepper">
            <button type="button" aria-label="کاهش تعداد صفحه" disabled={goal.daily <= 1} onClick={() => change({ ...goal, daily: goal.daily - 1 })}><Minus size={17} aria-hidden="true"/></button>
            <output aria-live="polite" aria-label="تعداد صفحه روزانه">{fa(goal.daily)}</output>
            <button type="button" aria-label="افزایش تعداد صفحه" disabled={goal.daily >= 60} onClick={() => change({ ...goal, daily: goal.daily + 1 })}><Plus size={17} aria-hidden="true"/></button>
          </div>
          <span className="profile-goal-unit">صفحه در روز</span>
        </div>
      </fieldset>
      <fieldset><legend>کدوم روزها مطالعه می‌کنی؟</legend>
        <p className="student-profile-subtitle">حداقل یک روز رو انتخاب کن؛ برای استراحت هم جا بذار.</p>
        <div className="profile-goal-chips profile-goal-days">
          {days.map((day, index) => <button key={day} type="button" className="profile-goal-chip" aria-pressed={goal.days.includes(index)} disabled={goal.days.length === 1 && goal.days.includes(index)} onClick={() => change({ ...goal, days: goal.days.includes(index) ? goal.days.filter(value => value !== index) : [...goal.days, index] })}>{day}</button>)}
        </div>
      </fieldset>
      <div className="profile-goal-countdown">
        <label htmlFor="profile-exam-days">تا آزمون چند روز مونده؟ <small>اختیاری</small></label>
        <div><input id="profile-exam-days" className="ui-input" type="number" min="1" max="730" step="1" inputMode="numeric" placeholder="مثلاً ۱۲۰" value={goal.exam} onChange={event => change({ ...goal, exam: event.target.value })}/><span>روز</span></div>
      </div>
      <div className="profile-goal-tip">
        <Sparkles size={20} aria-hidden="true"/>
        <p>{suggested ? <>برای مرور <strong>{fa(remaining)} صفحه</strong> باقی‌مونده تا آزمون، روزی حدود <strong>{fa(suggested)} صفحه</strong> بخون.</> : examDays > 0 && remaining && !studyDays ? 'در این بازه روزی برای مطالعه انتخاب نشده؛ روزهای مطالعه یا زمان آزمون رو تغییر بده.' : 'روزهای مطالعه و زمان آزمون رو مشخص کن تا با توجه به صفحات باقی‌موندهٔ کتابخانه، سرعت مطالعه رو پیشنهاد بدیم.'}</p>
        {!!suggested && suggested !== goal.daily && suggested <= 60 && <Button variant="secondary" type="button" onClick={() => change({ ...goal, daily: suggested })}>استفاده از پیشنهاد</Button>}
      </div>
      {!!suggested && suggested > 60 && <p className="student-profile-subtitle">این برنامه بیشتر از ۶۰ صفحه در روز نیاز داره؛ روزهای مطالعه یا زمان آزمون رو بیشتر کن.</p>}
      <div className="profile-goal-footer">
        <div><span>هدف هفتگی</span><strong>{fa(goal.daily * goal.days.length)} <small>صفحه</small></strong></div>
        <Button type="submit" disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره هدف'}</Button>
      </div>
      </fieldset>
      {status === 'saved' && <p className="profile-goal-saved" role="status"><Check size={18} aria-hidden="true"/>هدفت ذخیره شد.</p>}
      {status === 'error' && <Notice tone="error" live="assertive">ذخیره هدف ممکن نشد. دوباره تلاش کن.</Notice>}
    </form>
  </section>
}
