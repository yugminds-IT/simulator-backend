/**
 * Every book, grouped module → kit. Ids match the frontend routes (see frontend/src/access.js bookOfHash).
 * soon = still being written: it can be pushed ahead and opens once it ships.
 */
export const MODULES = [
  { id: 'coding', name: 'Block coding' },
  { id: 'robotics', name: 'Robotics' },
  { id: 'ai', name: 'AI & ML' },
] as const;

type Book = { id: string; module: string; kit: string; title: string; blurb: string; soon?: true };
export const BOOKS: Book[] = [
  { id: 'scratch', module: 'coding', kit: 'Scratch', title: 'Level 1: Scratch basics', blurb: 'Make a cat talk, glide and dance' },
  { id: 'c2', module: 'coding', kit: 'Scratch', title: 'Level 2: Games and stories', blurb: 'Variables, loops and messages', soon: true },
  { id: 'c3', module: 'coding', kit: 'Scratch', title: 'Level 3: Bigger projects', blurb: 'Plan and build bigger projects', soon: true },
  { id: 'l1', module: 'robotics', kit: 'Robo Coders kit', title: 'Level 1: Lights, sounds and buttons', blurb: 'LEDs, buzzer, buttons' },
  { id: 'l2', module: 'robotics', kit: 'Robo Coders kit', title: 'Level 2: Sense the world', blurb: 'Sensors and the screen' },
  { id: 'l3', module: 'robotics', kit: 'Robo Coders kit', title: 'Level 3: Build a robot car', blurb: 'Motors and the car' },
  { id: 'r1', module: 'robotics', kit: 'ESP32 Board kit', title: 'Level 1: Meet the board', blurb: 'The board and first projects' },
  { id: 'r2', module: 'robotics', kit: 'ESP32 Board kit', title: 'Level 2: Motors and sensors', blurb: 'L293D motors and sensors', soon: true },
  { id: 'r3', module: 'robotics', kit: 'ESP32 Board kit', title: 'Level 3: Robot projects', blurb: 'Robots that move on their own', soon: true },
  { id: 'jr', module: 'robotics', kit: 'Jr. Explorer kit', title: 'Level 1: Inputs and outputs', blurb: 'No-code projects' },
  { id: 'j2', module: 'robotics', kit: 'Jr. Explorer kit', title: 'Level 2: Sensors', blurb: 'Light, sound and touch', soon: true },
  { id: 'j3', module: 'robotics', kit: 'Jr. Explorer kit', title: 'Level 3: Moving robots', blurb: 'Motors and sensors together', soon: true },
  { id: 'a1', module: 'ai', kit: 'AI & ML', title: 'Level 1: Teach a computer', blurb: 'What AI is, then train a model on your examples' },
  { id: 'a2', module: 'ai', kit: 'AI & ML', title: 'Level 2: Smart projects', blurb: 'Use models in your projects', soon: true },
  { id: 'a3', module: 'ai', kit: 'AI & ML', title: 'Level 3: AI robots', blurb: 'Robots that see and hear', soon: true },
];
export const BOOK_IDS: string[] = BOOKS.map((b) => b.id);
