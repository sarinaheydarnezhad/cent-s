import { BarChart3, Clock3, Flag, ShieldCheck, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import './inspired-pages.css'

export function DiagnosticIntroPage() {
  return <div className="ita-assessment"><div className="container">
    <section className="ita-assessment-grid" aria-labelledby="assessment-title">
      <div className="ita-assessment-copy">
        <h1 id="assessment-title">اول جای خودت رو<br/>در آزمون پیدا کن!</h1>
        <p>یک درس یا مبحث رو انتخاب کن، به سؤال‌ها پاسخ بده و ببین کدوم بخش‌ها به مرور بیشتری نیاز دارن. مسیر مطالعه‌ات رو با شناخت بهتری شروع کن.</p>
        <div className="ita-duration"><Clock3 aria-hidden="true"/><span>مدت آزمون: <strong>حداکثر ۶۰ دقیقه</strong></span></div>
        <Link className="button button-primary button-large ita-assessment-start" to="/diagnostic/test">شروع تعیین سطح</Link>
      </div>
      <div className="ita-assessment-art" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}images/assessment-pisa-watercolor.png`} width="1122" height="1402" alt=""/></div>
      <aside className="ita-outcomes" aria-labelledby="outcomes-title"><h2 id="outcomes-title">در پایان چه چیزی می‌بینی؟</h2>
        <ul>
          <li><span className="ita-outcome-icon"><BarChart3 aria-hidden="true"/></span><div><h3>عملکردت در موضوع انتخابی</h3><p>درصد پاسخ‌های درست در درس یا مبحثت رو ببین.</p></div></li>
          <li><span className="ita-outcome-icon"><Target aria-hidden="true"/></span><div><h3>مباحث نیازمند مرور</h3><p>بدون برای پیشرفت، روی کدوم مباحث تمرکز کنی.</p></div></li>
          <li><span className="ita-outcome-icon"><Flag aria-hidden="true"/></span><div><h3>مسیر مطالعه‌ی مناسب</h3><p>پیشنهاد قدم بعدی رو براساس عملکردت ببین.</p></div></li>
        </ul>
        <div className="ita-privacy"><ShieldCheck aria-hidden="true"/><p>نتیجه و پاسخ‌هات پس از ثبت، در حساب شخصی‌ات ذخیره می‌شن.</p></div>
      </aside>
    </section>
  </div>
  </div>
}
