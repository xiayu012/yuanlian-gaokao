export const GRADE_NAMES = ['', '小学一年级', '小学二年级', '小学三年级', '小学四年级', '小学五年级', '小学六年级', '初一', '初二', '初三', '高一', '高二', '高三'];
export const gradeTerm = u => `${GRADE_NAMES[u.grade]}${u.term}学期`;
export const fmtDate = t => { const d = new Date(t + 8 * 3600000); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 周${'日一二三四五六'[d.getUTCDay()]}`; };
