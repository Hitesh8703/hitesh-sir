import Link from "next/link";
import "./subjects.css";
import { Carousel } from "@/components/carousel";
import { percent } from "@/lib/format";
import type { StudentSubject } from "../data";

/* Each subject gets an accent and a geometric engraving from its position, so any number of
   future subjects is covered without naming a single one in code. */
const ACCENTS = ["#d4b56e", "#6fb7ad", "#9fb4cf", "#cf9a72", "#a9bd8f", "#c9b9a0"];

function Engraving({ i }: { i: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1 } as const;
  const n = (k: number) => Array.from({ length: k }, (_, j) => j);
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {i % 6 === 0 && n(11).map((j) => <circle key={j} cx="300" cy="90" r={14 + j * 17} {...common} opacity={0.75 - j * 0.055} strokeDasharray={j % 3 === 2 ? "2 7" : undefined} />)}
      {i % 6 === 1 && n(12).map((j) => <path key={j} d={`M${150 + j * 22},210 V${170 - ((j * 53) % 120)} H${164 + j * 22} V210`} {...common} opacity={0.3 + j * 0.05} />)}
      {i % 6 === 2 && n(9).map((j) => <path key={j} d={`M0,${60 + j * 18} C110,${10 + j * 22} 230,${160 - j * 8} 400,${30 + j * 15}`} {...common} opacity={0.75 - j * 0.06} />)}
      {i % 6 === 3 && n(8).map((j) => <path key={j} d={`M300,${95 - (14 + j * 18)} l${14 + j * 18},${14 + j * 18} l-${14 + j * 18},${14 + j * 18} l-${14 + j * 18},-${14 + j * 18} Z`} {...common} opacity={0.8 - j * 0.08} />)}
      {i % 6 === 4 && n(24).map((j) => <path key={j} d={`M300,100 L${(300 + 260 * Math.cos((j * Math.PI) / 12)).toFixed(1)},${(100 + 260 * Math.sin((j * Math.PI) / 12)).toFixed(1)}`} {...common} opacity={j % 2 ? 0.25 : 0.6} />)}
      {i % 6 === 5 && n(40).map((j) => <path key={j} d={`M${170 + (j % 8) * 30 + (Math.floor(j / 8) % 2) * 15},${10 + Math.floor(j / 8) * 40} l14,8 v16 l-14,8 l-14,-8 v-16 Z`} {...common} opacity={0.2 + ((j * 7) % 5) * 0.13} />)}
      {i % 6 === 4 && <circle cx="300" cy="100" r="34" fill="#16233a" stroke="currentColor" strokeWidth="1.5" />}
    </svg>
  );
}

export function SubjectCarousel({ subjects }: { subjects: StudentSubject[] }) {
  return (
    <Carousel label="Subjects" variant="subject">
      {subjects.map((s, i) => {
        const total = s.papers.length;
        const qp = s.papers.filter((p) => p.kind === "question_paper").length;
        const done = s.papers.filter((p) => p.status === "completed").length;
        return (
          <Link key={s.id} href={`/subjects/${s.id}`} draggable={false} className="hs-subject" style={{ "--acc": ACCENTS[i % ACCENTS.length] } as React.CSSProperties}>
            <div className="hs-subject-art">
              <Engraving i={i} />
            </div>
            <div className="hs-subject-body">
              <h2>{s.name}</h2>
              <dl className="hs-counts">
                <div><dt>Question papers</dt><dd>{qp}</dd></div>
                <div><dt>Study materials</dt><dd>{total - qp}</dd></div>
                <div><dt>Total resources</dt><dd>{total}</dd></div>
              </dl>
              <div>
                <p className="hs-row">
                  <b>{done} completed</b>
                  <span>{total - done} remaining · {percent(done, total)}%</span>
                </p>
                <div className="hs-bar"><span style={{ width: `${percent(done, total)}%` }} /></div>
              </div>
              <span className="hs-cta">Open subject</span>
            </div>
          </Link>
        );
      })}
    </Carousel>
  );
}
