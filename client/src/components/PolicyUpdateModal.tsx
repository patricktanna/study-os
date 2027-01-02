import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";

const DISMISS_KEY = "termtrail:ru-policy-notice-2027-01-v2:dismissed";

export function PolicyUpdateModal({
  suppressed = false,
  onGoToLibrary,
}: {
  suppressed?: boolean;
  onGoToLibrary: () => void;
}) {
  const { lang } = useT();
  const th = lang === "th";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (suppressed) return;
    try {
      if (localStorage.getItem(DISMISS_KEY) !== "1") {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }
  }, [suppressed]);

  if (!open || suppressed) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(11, 11, 24, 0.65)", backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-update-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl flex flex-col max-h-[85vh]"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
      >
        <div className="px-5 pt-5 pb-3 border-b" style={{ borderColor: "var(--border)" }}>
          <h2 id="policy-update-title" className="text-base font-bold leading-snug">
            {th ? "ประกาศจากน้องเทอมและทีมงาน Termtrail" : "Announcement from Nong Term & the Termtrail Team"}
          </h2>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-3 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {th ? (
            <>
              <p>
                สวัสดีค่ะพี่ๆ น้องๆ นักศึกษาทุกคน<br />
                วันนี้น้องเทอมมีเรื่องสำคัญอยากแจ้งให้ทุกคนทราบนะคะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>1. การปรับบริการใน Termtrail</strong><br />
                ทีมงานเคารพสิทธิ์และนโยบายของมหาวิทยาลัย เพื่อให้บริการสอดคล้องกับข้อกำหนดการใช้งานของเว็บไซต์ RU On Demand เราจึงขอปิดสรุปคำบรรยาย คำถอดความ แบบทดสอบ และข้อสอบจำลอง ตั้งแต่วันที่ 2 ม.ค. 2570 ค่ะ
              </p>
              <p>
                ทุกคนยังใช้ตารางเรียน ตารางสอบ แผนอ่าน และโน้ตที่เขียนเองได้ตามปกติ ส่วนวิดีโอบรรยาย รับชมได้ที่เว็บไซต์ RU On Demand โดยตรง ทีมงานกำลังเตรียมเนื้อหาช่วยทบทวนชุดใหม่ โดยจะเลือกใช้แหล่งข้อมูลที่มีสิทธิ์ใช้งานอย่างถูกต้อง พร้อมเมื่อไรจะรีบแจ้งนะคะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>2. ความตั้งใจของ Termtrail</strong><br />
                Termtrail เริ่มต้นจากความเชื่อว่านักศึกษาทุกคน ไม่ว่าจะมีต้นทุนชีวิตแบบไหน หรือต้องทำงานควบคู่ไปกับการเรียน ควรมีโอกาสเข้าถึงเครื่องมือช่วยเรียนที่ดีอย่างเท่าเทียมกัน โดยเฉพาะนักศึกษาที่อาจไม่สามารถเข้าถึงบริการ AI ระดับสูงแบบเสียค่าใช้จ่ายได้ เราจึงเปิดให้ใช้งานฟรีในขณะนี้ และความตั้งใจนี้ยังเหมือนเดิมค่ะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>3. ความหวังต่ออนาคตการศึกษาไทย</strong><br />
                มหาวิทยาลัยรามคำแหงเปิดโอกาสทางการศึกษาให้คนจำนวนมาก รวมถึงคนที่ต้องทำงานไปด้วยเรียนไปด้วย น้องเทอมหวังว่าเราจะได้เป็นแรงเล็กๆ ที่ช่วยสนับสนุนนักศึกษาเหล่านี้ และหวังให้นักศึกษาไทยทุกคนได้ใช้เทคโนโลยีเพื่อการเรียนรู้อย่างทั่วถึง เหมาะสม และเคารพสิทธิ์ของเจ้าของผลงานค่ะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>4. ก้าวต่อไป</strong><br />
                Termtrail จะพัฒนาต่อไปโดยเคารพกติกาของมหาวิทยาลัย หากมีโอกาส ทีมงานยินดีร่วมมือกับมหาวิทยาลัยโดยไม่คิดค่าใช้จ่าย เพื่อพัฒนาเครื่องมือการเรียนรู้ที่เป็นประโยชน์กับนักศึกษาค่ะ
              </p>
              <p>
                ขออภัยที่การปรับครั้งนี้กระทบการเตรียมสอบของหลายคน และขอบคุณที่เดินทางร่วมกันเสมอมานะคะ น้องเทอมจะยังช่วยวางแผนและเป็นกำลังใจให้ทุกคนจนถึงวันรับปริญญาค่ะ
              </p>
              <p style={{ color: "var(--text-primary)" }}>
                ด้วยความเคารพและห่วงใย<br />
                <strong>น้องเทอมและทีมงาน Termtrail 🌱</strong>
              </p>
              <p className="text-xs pt-1" style={{ color: "var(--text-secondary)" }}>
                Termtrail พัฒนาโดยทีมงานอิสระ ไม่ใช่แอปของมหาวิทยาลัย
              </p>
            </>
          ) : (
            <>
              <p>
                Hello everyone,<br />
                Nong Term has an important update to share with all students today.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>1. Service Update in Termtrail</strong><br />
                Our team respects the university&apos;s rights and policies. To stay aligned with RU On Demand&apos;s Terms of Use, we are retiring lecture summaries, transcripts, lecture quizzes, and legacy mock exams starting January 2, 2027.
              </p>
              <p>
                You can still use your class schedule, exam timetable, study plan, and personal notes as usual, and watch lecture videos directly on RU On Demand. Our team is preparing new study review materials using properly licensed and open sources, and will update you as soon as they are ready.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>2. Termtrail&apos;s Mission</strong><br />
                Termtrail began from the belief that every student—regardless of background or whether they work while studying—deserves equal access to great study tools, especially students who may not be able to afford paid top-tier AI services. That is why Termtrail is free right now, and that mission has not changed.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>3. Hope for Thai Education</strong><br />
                Ramkhamhaeng University opens educational opportunities for so many people, including working students. Nong Term hopes to be a small helping hand supporting these students, and hopes every Thai student can use learning technology equitably, responsibly, and with respect for content owners&apos; rights.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>4. Moving Forward</strong><br />
                Termtrail will continue improving while respecting the university&apos;s rules. If the opportunity arises, our team would gladly collaborate with the university free of charge to build useful learning tools for students.
              </p>
              <p>
                We are sorry that this change affects exam prep for many of you, and thank you for walking this journey with us. Nong Term will keep helping you plan and cheering you on all the way to graduation.
              </p>
              <p style={{ color: "var(--text-primary)" }}>
                With respect and care,<br />
                <strong>Nong Term &amp; the Termtrail Team 🌱</strong>
              </p>
              <p className="text-xs pt-1" style={{ color: "var(--text-secondary)" }}>
                Termtrail is developed by an independent team and is not an official university app.
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t flex flex-wrap justify-end gap-2" style={{ borderColor: "var(--border)" }}>
          <button
            type="button"
            onClick={dismiss}
            className="min-h-11 px-4 rounded-xl text-sm font-medium border cursor-pointer"
            style={{ borderColor: "var(--border)", color: "var(--text-primary)", background: "transparent" }}
          >
            {th ? "เข้าใจแล้ว" : "Got it"}
          </button>
          <button
            type="button"
            onClick={() => {
              dismiss();
              onGoToLibrary();
            }}
            className="min-h-11 px-4 rounded-xl text-sm font-semibold cursor-pointer"
            style={{ background: "var(--accent)", color: "#fff" }}
          >
            {th ? "เปิดคลังเนื้อหา" : "Open Library"}
          </button>
        </div>
      </div>
    </div>
  );
}
