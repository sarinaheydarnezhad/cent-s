import { ArrowLeft, ArrowUpRight, BookOpen, Layers, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CourseCatalog } from '../CourseCatalog'

export function ExamPage() {
  return <div className="exam-guide">
    <div className="container exam-guide-content">
      <section className="exam-guide-hero" aria-labelledby="exam-title">
        <div className="exam-guide-copy">
          <span className="exam-guide-pill"><BookOpen size={20} aria-hidden="true"/> مسیر آمادگی <bdi lang="en">Itatest</bdi></span>
          <h1 id="exam-title">برای <bdi lang="en">CEnT-S</bdi>، قدم‌به‌قدم آماده شو.</h1>
          <p>از میان درس‌های منتشرشده انتخاب کن، فصل‌ها و مباحث رو ببین و آمادگی‌ات رو در هر موضوع ارزیابی کن.</p>
        </div>
        <img className="exam-guide-art" src={`${import.meta.env.BASE_URL}images/exam-colosseum.webp`}
          width={1774} height={887} fetchPriority="high" alt=""/>
      </section>
      <div className="exam-guide-panels">
        <section className="exam-guide-panel exam-guide-study">
          <BookOpen className="exam-guide-study-icon" aria-hidden="true"/>
          <div>
            <h2>مطالعه و تمرین، با یک مسیر مشخص</h2>
            <p>درس‌نامه‌های هر درس، سؤال‌های موضوعی و پاسخ‌های تشریحی، در کنار هم.</p>
            <span className="exam-guide-current">مسیر فعلی <bdi lang="en">CEnT-S</bdi></span>
          </div>
        </section>
        <section className="exam-guide-panel exam-guide-diagnostic">
          <div>
            <h2>از کجا شروع کنم؟</h2>
            <p>اگه نمی‌دونی الان باید روی چه مباحثی تمرکز کنی، اول سطح خودت رو بسنج.</p>
            <Link className="button button-primary course-action" to="/diagnostic/intro">شروع تعیین سطح<ArrowLeft size={20} aria-hidden="true"/></Link>
          </div>
          <div className="exam-guide-target" aria-hidden="true"><Target/><ArrowUpRight className="exam-guide-target-arrow"/></div>
        </section>
      </div>
      <section className="exam-guide-subjects" aria-labelledby="exam-courses">
        <div className="course-section-heading">
          <span className="course-icon"><Layers aria-hidden="true"/></span>
          <div>
            <h2 id="exam-courses">درس‌ها و مباحث منتشرشده</h2>
            <p>جزئیات فصل‌ها، مطالعه و دسترسی به منابع رو در صفحه هر درس ببین.</p>
          </div>
        </div>
        <CourseCatalog/>
      </section>
    </div>
    <div className="exam-guide-waves" aria-hidden="true"/>
  </div>
}
