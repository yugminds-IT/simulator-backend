import { covers, granted, schoolBooks, studentBooks, type Grant } from './access';

const g = (schoolId: string, grade: string, section: string, book: string): Grant => ({ schoolId, grade, section, book });
const at = (schoolId: string, grade: string | null, section: string | null) => ({ schoolId, grade, section });

describe('access', () => {
  it('matches whole-school, whole-grade and one-section grants', () => {
    const p = at('s1', 'Grade 5', 'Section A');
    expect(covers(g('s1', '', '', 'l1'), p)).toBe(true);
    expect(covers(g('s1', '5', '', 'l1'), p)).toBe(true);
    expect(covers(g('s1', '5', 'a', 'l1'), p)).toBe(true);
    expect(covers(g('s1', '5', 'b', 'l1'), p)).toBe(false);
    expect(covers(g('s1', '6', '', 'l1'), p)).toBe(false);
    expect(covers(g('s2', '', '', 'l1'), p)).toBe(false);
  });

  it('gives an unplaced student only whole-school grants', () => {
    expect(covers(g('s1', '', '', 'l1'), at('s1', null, null))).toBe(true);
    expect(covers(g('s1', '5', '', 'l1'), at('s1', null, null))).toBe(false);
  });

  it('a student gets granted books, plus extras, minus books switched off for them', () => {
    const grants = [g('s1', '5', 'a', 'l1'), g('s1', '', '', 'r1'), g('s1', '6', '', 'l2')];
    const got = studentBooks(grants, [at('s1', '5', 'A')], [{ book: 'r1', off: true }, { book: 'jr', off: false }]);
    expect([...got].sort()).toEqual(['jr', 'l1']);
  });

  it('a teacher sees books granted to any of their sections', () => {
    const grants = [g('s1', '5', 'a', 'l1'), g('s1', '5', 'b', 'l2'), g('s1', '', '', 'r1'), g('s2', '', '', 'jr')];
    expect([...granted(grants, [{ schoolId: 's1', grade: '5', section: 'Section A' }])].sort()).toEqual(['l1', 'r1']);
    expect([...granted(grants, [])]).toEqual([]);
  });

  it('a school admin sees every book granted anywhere in their schools', () => {
    const grants = [g('s1', '5', 'a', 'l1'), g('s1', '6', '', 'l2'), g('s2', '', '', 'jr')];
    expect([...schoolBooks(grants, ['s1'])].sort()).toEqual(['l1', 'l2']);
  });
});
