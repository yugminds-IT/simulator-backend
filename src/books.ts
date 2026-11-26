/** Books a student can be given. Ids match the frontend routes (see frontend/src/access.js). */
export const BOOKS = [
  { id: 'l1', title: 'Tech Explorers Level 1', blurb: 'Lights, sounds and buttons' },
  { id: 'l2', title: 'Tech Explorers Level 2', blurb: 'Sense the world' },
  { id: 'l3', title: 'Tech Explorers Level 3', blurb: 'Build a robot car' },
  { id: 'jr', title: 'Jr. Explorer kit', blurb: 'No-code projects' },
  { id: 'scratch', title: 'Scratch Coding', blurb: 'Drag-and-drop coding', adminOnly: true }, // admins only for now
] as const;
export const BOOK_IDS: string[] = BOOKS.map((b) => b.id);
/** Books teachers can open and give to students (admin-only books are neither). */
export const ASSIGNABLE = BOOKS.filter((b) => !('adminOnly' in b));
export const ASSIGNABLE_IDS: string[] = ASSIGNABLE.map((b) => b.id);
