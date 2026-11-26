import { mockPatients } from '../data/patientData';
import { evaluateLab } from './labReference';
import { EducationRecord } from './educationHistory';

// 沒有「完成當下快照」的紀錄（示範用的種子紀錄，或快照功能出現前存下的舊紀錄），
// 顯示衛教紀錄單前依病歷號與紀錄日期補上病患資料與紀錄日期前最近一筆檢驗，
// 讓每一筆紀錄都能以同一種版型呈現。種子紀錄標 illustrative，其他標 backfilled。
export function ensureSnapshot(rec: EducationRecord): EducationRecord {
  if (rec.snapshot) return rec;
  const p = mockPatients.find((x) => x.id === rec.patientId);
  if (!p || p.labHistory.length === 0) return rec;
  const ym = rec.date.slice(0, 7);
  const upTo = p.labHistory.filter((l) => l.date <= ym);
  const lab = upTo[upTo.length - 1] ?? p.labHistory[0];
  return {
    ...rec,
    snapshot: {
      ...(rec.id.startsWith('sess_seed') ? { illustrative: true } : { backfilled: true }),
      age: p.age,
      gender: p.gender,
      height: p.height,
      weight: p.weight,
      bmi: p.bmi,
      diagnosis: p.diagnosis,
      labDate: lab.date,
      labs: evaluateLab(lab, p.gender).map((r) => ({
        labelZh: r.labelZh,
        labelEn: r.labelEn,
        value: r.value,
        unit: r.unit,
        reference: r.reference,
        status: r.status,
      })),
    },
  };
}
