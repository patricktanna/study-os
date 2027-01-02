import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";

const DISMISS_KEY = "termtrail:ru-policy-notice-2027-01:dismissed";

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
            {th ? "ประกาศจากน้องเทอมและทีมงาน Termtrail 🌱" : "Announcement from Nong Term & the Termtrail Team 🌱"}
          </h2>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-3 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {th ? (
            <>
              <p>สวัสดีค่ะพี่ๆ น้องๆ นักศึกษาทุกคน วันนี้น้องเทอมมีเรื่องสำคัญที่อยากแจ้งให้ทุกคนทราบอย่างตรงไปตรงมานะคะ</p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>1. การปรับรูปแบบสรุปเนื้อหา โน้ต และข้อสอบใน Termtrail</strong><br />
                สืบเนื่องจากข้อกำหนดและเงื่อนไขการใช้งานฉบับใหม่ของเว็บไซต์ RU On Demand ที่กำหนดข้อจำกัดเกี่ยวกับการนำเนื้อหาบนระบบวิดีโอไปใช้ร่วมกับระบบปัญญาประดิษฐ์ (AI) ทีมงาน Termtrail เคารพสิทธิ์และนโยบายของมหาวิทยาลัยอย่างเต็มที่ จึงขอ <strong>ยุติการให้บริการสรุปคำบรรยาย โน้ต แบบทดสอบ และข้อสอบจำลองในส่วนที่เชื่อมโยงกับระบบวิดีโอบรรยายเดิมทั้งหมด</strong> ตั้งแต่นี้เป็นต้นไปค่ะ
              </p>
              <p>
                นักศึกษายังสามารถใช้งาน Termtrail ได้อย่างต่อเนื่อง โดยเราจะปรับรูปแบบเป็นการ <strong>เชื่อมลิงก์ไปยังแหล่งเรียนรู้อย่างเป็นทางการของมหาวิทยาลัยโดยตรง</strong> ควบคู่กับ <strong>สรุปอ่านไวตามโครงสร้างรายวิชา (Study Guides) และแนวข้อสอบฝึกหัดที่เรียบเรียงขึ้นใหม่ทั้งหมด</strong> จากองค์ความรู้ทางวิชาการและแหล่งข้อมูลอื่นที่เปิดเผยและถูกต้องค่ะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>2. จุดเริ่มต้นและความตั้งใจของ Termtrail</strong><br />
                Termtrail เป็นโครงการอาสาที่เปิดให้ใช้งาน <strong>ฟรี</strong> เพราะเราเชื่อว่านักศึกษาไทยทุกคน—ไม่ว่าจะมีต้นทุนชีวิตแบบไหน หรือต้องทำงานประจำควบคู่ไปกับการเรียน—ควรมีโอกาสเรียนรู้บน <strong>สนามแข่งขันที่เท่าเทียม</strong> กับผู้ที่มีกำลังทรัพย์ในการเข้าถึงเครื่องมือ AI ระดับสูงเพื่อช่วยในการเรียน ในความเป็นจริง ไม่มีมาตรการใดที่จะจำกัดไม่ให้ผู้คนใช้ AI ในการเรียนรู้ได้อย่างแท้จริง Termtrail จึงถูกสร้างขึ้นเพื่อช่วยให้นักศึกษาที่ไม่ได้มีแต้มต่อเหล่านั้น สามารถก้าวทันและแข่งขันได้ในโลกที่เปลี่ยนแปลงอย่างรวดเร็วค่ะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>3. ความห่วงใยและความหวังต่ออนาคตการศึกษาไทย</strong><br />
                แม้ทีมงานจะปฏิบัติตามข้อกำหนดของมหาวิทยาลัยอย่างเคร่งครัด แต่น้องเทอมหวังว่าเหตุการณ์ครั้งนี้จะช่วยจุดประกายให้สังคมและผู้เกี่ยวข้องมองเห็นความเสี่ยงสำคัญของโลกยุคใหม่—โลกที่หากปล่อยให้ <strong>เฉพาะผู้ที่มีกำลังทรัพย์เท่านั้น</strong> ที่เข้าถึงความได้เปรียบจาก AI ได้ ช่องว่างความเหลื่อมล้ำทางการศึกษาจะยิ่งถ่างกว้างขึ้นกว่าเดิม ในวันที่เทคโนโลยีนี้กำลังกลายเป็นเครื่องมือการเรียนรู้มาตรฐานของคนทั้งโลก น้องเทอมหวังเป็นอย่างยิ่งว่าสถาบันการศึกษาจะช่วยเปิดพื้นที่และส่งเสริมให้นักศึกษาทุกคนเข้าถึงเครื่องมือช่วยเรียนอย่างทั่วถึงผ่านบริการในลักษณะเดียวกับ Termtrail เพื่อให้นักศึกษาไทยสามารถเติบโตและแข่งขันในเศรษฐกิจโลกได้อย่างภาคภูมิใจค่ะ
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>4. ก้าวต่อไปของ Termtrail</strong><br />
                Termtrail จะยังคงพัฒนาและดำเนินงานต่อไปภายใต้กรอบกติกาและความประสงค์ของมหาวิทยาลัยอย่างเคร่งครัด และหากในอนาคตทางมหาวิทยาลัยเปิดโอกาสหรือเปลี่ยนมุมมอง ทีมงานของเรายินดีอย่างยิ่งที่จะ <strong>ร่วมมือกับมหาวิทยาลัยโดยไม่คิดค่าใช้จ่ายใดๆ</strong> เพื่อร่วมกันพัฒนา Termtrail ให้เป็นเครื่องมือการเรียนรู้ที่ดียิ่งขึ้นสำหรับนักศึกษาทุกคนที่มีความมุ่งมั่นอยากพัฒนาตัวเองค่ะ
              </p>
              <p style={{ color: "var(--text-primary)" }}>
                ด้วยความเคารพและห่วงใยเสมอ — <strong>น้องเทอม และทีมงาน Termtrail</strong> 🌱
              </p>
            </>
          ) : (
            <>
              <p>Hello everyone — Nong Term has an important update to share openly with all students today.</p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>1. Updating Summaries, Notes, and Practice Exams</strong><br />
                Following the new Terms of Use on RU On Demand restricting the use of video content with AI, Termtrail fully respects the university&apos;s rights and policies and is <strong>retiring all lecture summaries, notes, quizzes, and mock exams linked to the previous lecture video system</strong> effective immediately.
              </p>
              <p>
                You can keep using Termtrail as usual: we are transitioning to <strong>direct links to official RU learning resources</strong> alongside <strong>brand-new Syllabus Study Guides and original practice exams</strong> written independently from standard academic knowledge and open sources.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>2. Why Termtrail Exists</strong><br />
                Termtrail is a <strong>free</strong> volunteer project built so every Thai student—including those working full-time—can learn on an <strong>even playing field</strong> alongside those who can afford paid AI study tools. Since there is no real way to prevent people from using AI to learn, Termtrail was created so students without those financial advantages aren&apos;t left behind.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>3. Our Hope for Thai Education</strong><br />
                While we strictly comply with the university&apos;s wishes, we hope this raises awareness of the risk of a world where <strong>only the wealthy</strong> have the learning advantages of AI. As this technology becomes standard worldwide, we hope schools will open space for equitable AI study tools so Thai students can compete strongly in the global economy.
              </p>
              <p>
                <strong style={{ color: "var(--text-primary)" }}>4. Looking Ahead</strong><br />
                Termtrail will continue operating in full accordance with the university&apos;s wishes—and if the university ever wishes to collaborate, we will gladly work with the school <strong>completely free of charge</strong> to make Termtrail an even stronger resource for motivated students.
              </p>
              <p style={{ color: "var(--text-primary)" }}>
                With care always — <strong>Nong Term &amp; the Termtrail Team</strong> 🌱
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
            {th ? "เปิดสรุปอ่านไว (Study Guides)" : "Open Study Guides"}
          </button>
        </div>
      </div>
    </div>
  );
}
