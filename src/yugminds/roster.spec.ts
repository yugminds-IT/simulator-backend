import { inTeacherSections, norm, RosterStudent } from './roster';

const st = (id: number, schoolId: string, grade: string | null, section: string | null): RosterStudent =>
  ({ id, name: `S${id}`, email: `s${id}@x.in`, schoolId, school: 'X', grade, section });

describe('roster', () => {
  it('normalises grade/section labels the way Yugminds does', () => {
    expect(norm('Section A')).toBe('a');
    expect(norm(' Grade 5 ')).toBe('5');
    expect(norm(null)).toBe('');
  });

  it('keeps only students in the teacher sections, grade-aware and per school', () => {
    const students = [st(1, 's1', '5', 'Section A'), st(2, 's1', '6', 'A'), st(3, 's2', '5', 'A'), st(4, 's1', 'Grade 5', 'a'), st(5, 's1', null, null)];
    const got = inTeacherSections([{ schoolId: 's1', grade: '5', section: 'A' }], students).map((s) => s.id);
    expect(got).toEqual([1, 4]); // 6-A (other grade), s2 (other school) and unplaced students are left out
  });

  it('gives nobody to a teacher without sections', () => {
    expect(inTeacherSections([], [st(1, 's1', '5', 'A')])).toEqual([]);
  });
});
