export interface TeamMember {
  name: string;
  id: string;
  role: string;
  accent: string;
  photo: string;
  photoPos: string;
}

export interface SummaryCardItem {
  title: string;
  formula: string;
  meaning: string;
  accent: 'cyan' | 'blue' | 'gold' | 'emerald' | 'rose';
}

export interface SlideDefinition {
  index: number; // 1..11
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  definition?: string;
  formula?: string;
  formulaUnit?: string;
  example?: string;
  keyPoints?: string[];
  quickTip?: string;
  tipLabel?: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    name: 'ABU SALEH M A RAFI',
    id: '262-35-075',
    role: 'Mechanics & 3D Lab Lead',
    accent: '#22d3ee',
    photo: '/assets/team/rafi.jpg',
    photoPos: '50% 14%',
  },
  {
    name: 'MD. Siyam',
    id: '262-35-091',
    role: 'Energy & Kinematics',
    accent: '#3b82f6',
    photo: '/assets/team/siyam.jpg',
    photoPos: '50% 20%',
  },
  {
    name: 'Ankur Kumar Das',
    id: '262-35-080',
    role: 'Momentum & Impulse',
    accent: '#f5b942',
    photo: '/assets/team/ankur.jpg',
    photoPos: '46% 20%',
  },
  {
    name: 'MD Rakib',
    id: '262-35-089',
    role: 'Collisions & Research',
    accent: '#34d399',
    photo: '/assets/team/rakib.jpg',
    photoPos: '46% 15%',
  },
];

export const SUMMARY_CARDS: SummaryCardItem[] = [
  {
    title: 'Work',
    formula: 'W = F d cos θ',
    meaning: 'Force moving an object over a distance transfers energy.',
    accent: 'cyan',
  },
  {
    title: 'Energy',
    formula: 'KE = ½mv²   |   PE = mgh',
    meaning: 'Stored or active ability to make objects move and do work.',
    accent: 'blue',
  },
  {
    title: 'Conservation of Energy',
    formula: 'KE + PE = constant',
    meaning: 'Total energy stays the same; it only changes form.',
    accent: 'gold',
  },
  {
    title: 'Momentum',
    formula: 'p = m × v',
    meaning: 'How hard it is to stop a moving object (mass × speed).',
    accent: 'emerald',
  },
  {
    title: 'Impulse',
    formula: 'J = F Δt = Δp',
    meaning: 'A force acting over time changes an object’s momentum.',
    accent: 'rose',
  },
];

export const SLIDES: SlideDefinition[] = [
  {
    index: 1,
    id: 'title',
    category: 'University Physics Presentation',
    title: 'Work, Energy, Conservation Law, Momentum & Impulse',
    subtitle: 'Understanding the Physics of Motion',
    cameraPos: [0, 2.2, 9.2],
    cameraTarget: [0, 0.3, 0],
  },
  {
    index: 2,
    id: 'team',
    category: 'Research Group',
    title: 'Our Team',
    subtitle: 'Meet the presenters behind this interactive 3D physics laboratory.',
    cameraPos: [0, 2.6, 10.2],
    cameraTarget: [0, 0.4, 0],
  },
  {
    index: 3,
    id: 'work',
    category: 'Concept 01',
    title: 'Work',
    definition:
      'Work is done when a force moves an object. If you push a box and it moves, you did work.',
    formula: 'W = F × d × cos θ',
    formulaUnit: 'Unit: Joule (J = N·m)',
    example: 'Pushing a shopping cart across a store or lifting a heavy backpack.',
    keyPoints: [
      'No movement means zero work, even if you push very hard.',
      'Only the part of the force in the direction of motion does work.',
      'Work is measured in Joules (1 J = 1 Newton pushing for 1 meter).',
    ],
    tipLabel: 'Quick Tip',
    quickTip:
      'Holding a heavy bag still makes your arms tired, but in physics your work is 0 J because distance d = 0!',
    cameraPos: [3.2, 3.2, 8.2],
    cameraTarget: [-0.8, 0.7, 0],
  },
  {
    index: 4,
    id: 'energy',
    category: 'Concept 02',
    title: 'Energy',
    definition:
      'Energy is the ability to do work. We cannot see it directly, but we can see what it does.',
    formula: 'KE = ½mv²   |   PE = mgh',
    formulaUnit: 'Unit: Joule (J)',
    example: 'A moving car (kinetic), a ball high on a hill (potential), or a stretched spring.',
    keyPoints: [
      'Kinetic Energy (KE) is the energy of motion — faster means much more KE.',
      'Potential Energy (PE) is stored energy from height or position.',
      'Both forms are measured in Joules and can turn into each other.',
    ],
    tipLabel: 'Fun Fact',
    quickTip:
      'Doubling a car’s speed makes its kinetic energy 4 times larger because speed is squared (v²)!',
    cameraPos: [3.4, 2.9, 8.6],
    cameraTarget: [-0.9, 1.4, 0],
  },
  {
    index: 5,
    id: 'work-energy',
    category: 'Concept 03',
    title: 'Work–Energy Theorem',
    definition:
      'The total work done on an object equals the exact change in its kinetic energy.',
    formula: 'W = ΔKE = ½mv² − ½mu²',
    formulaUnit: 'Positive W speeds up · Negative W slows down',
    example:
      'A car speeding up on a road — the engine’s work turns directly into extra kinetic energy.',
    keyPoints: [
      'Doing positive work on a moving object increases its speed and KE.',
      'Brakes do negative work, taking KE away and turning it into heat.',
      'It connects force and distance directly to speed without needing time.',
    ],
    tipLabel: 'Quick Tip',
    quickTip:
      'Press "Push Car" below to add a pulse of work and watch the speed and KE meter climb immediately.',
    cameraPos: [3.8, 2.6, 7.6],
    cameraTarget: [-0.9, 0.65, 0],
  },
  {
    index: 6,
    id: 'conservation-energy',
    category: 'Concept 04',
    title: 'Conservation of Energy',
    definition:
      'Energy is never created or destroyed. It only changes from one form to another.',
    formula: 'Total Energy = KE + PE = constant',
    formulaUnit: 'With friction: KE + PE + Heat = constant',
    example: 'A swinging pendulum, a falling ball, or a skateboard riding inside a half-pipe.',
    keyPoints: [
      'At the top of the ramp, PE is maximum and KE is zero.',
      'At the bottom of the ramp, PE turns into maximum KE and top speed.',
      'When friction is ON, mechanical energy slowly converts into thermal heat.',
    ],
    tipLabel: 'Fun Fact',
    quickTip:
      'Toggle Friction ON to watch glowing sparks carry mechanical energy away into the gold Heat bar while Total Energy stays constant.',
    cameraPos: [3.4, 3.3, 8.8],
    cameraTarget: [-0.9, 1.1, 0],
  },
  {
    index: 7,
    id: 'momentum',
    category: 'Concept 05',
    title: 'Momentum',
    definition:
      'Momentum tells how hard it is to stop a moving object. Heavier and faster means more momentum.',
    formula: 'p = m × v',
    formulaUnit: 'Unit: kg·m/s (vector with direction)',
    example:
      'A heavy truck and a light bicycle moving at the same speed — the truck has far more momentum.',
    keyPoints: [
      'Momentum depends on both mass (m) and velocity (v).',
      'A resting object has zero momentum, no matter how heavy it is.',
      'Momentum has direction, shown by the glowing arrow ahead of each vehicle.',
    ],
    tipLabel: 'Quick Tip',
    quickTip:
      'Try giving the lightweight bicycle a huge speed — even then, a heavy truck carries enormous momentum!',
    cameraPos: [3.8, 3.0, 8.6],
    cameraTarget: [-0.8, 0.85, 0],
  },
  {
    index: 8,
    id: 'impulse',
    category: 'Concept 06',
    title: 'Impulse',
    definition:
      'Impulse is a force acting for some amount of time. It changes the momentum of an object.',
    formula: 'J = F × Δt = Δp = mv − mu',
    formulaUnit: 'Unit: N·s = kg·m/s (Area under F–t curve)',
    example:
      'Kicking a football, hitting a cricket ball, or a car airbag stretching stopping time to lower impact force.',
    keyPoints: [
      'The same momentum change can happen with a huge short force or a gentler longer force.',
      'Airbags and crumple zones increase Δt so peak force F drops dramatically.',
      'The shaded area under the Force vs. Time curve equals the exact impulse J.',
    ],
    tipLabel: 'Quick Tip',
    quickTip:
      'Switch between "With Airbag" and "Without Airbag" and click Replay Impact to see how the force curve flattens while the area stays equal!',
    cameraPos: [3.3, 2.9, 8.9],
    cameraTarget: [-0.5, 0.9, 0],
  },
  {
    index: 9,
    id: 'collisions',
    category: 'Concept 07',
    title: 'Conservation of Momentum',
    definition:
      'In any collision, total momentum before equals total momentum after, if no outside force acts.',
    formula: 'm₁u₁ + m₂u₂ = m₁v₁ + m₂v₂',
    formulaUnit: 'Always conserved in isolated collisions',
    example: 'Billiard balls clicking across a table or a metallic Newton’s cradle.',
    keyPoints: [
      'Elastic collisions bounce cleanly and conserve both momentum and kinetic energy.',
      'Inelastic collisions stick together — momentum stays equal, while some KE turns into heat and sound.',
      'Watch the live Before and After readouts stay locked to the exact same value.',
    ],
    tipLabel: 'Fun Fact',
    quickTip:
      'In a Newton’s cradle, releasing 1 steel sphere transfers both momentum and kinetic energy straight through the middle spheres to launch 1 sphere out!',
    cameraPos: [3.2, 3.1, 8.5],
    cameraTarget: [-0.8, 0.95, 0],
  },
  {
    index: 10,
    id: 'summary',
    category: 'Synthesis',
    title: 'Quick Summary',
    subtitle: 'Five core laws that describe how forces transfer energy and shape motion.',
    cameraPos: [0, 2.4, 9.6],
    cameraTarget: [0, 0.4, 0],
  },
  {
    index: 11,
    id: 'thank-you',
    category: 'Conclusion',
    title: 'THANK YOU',
    subtitle: 'Any Questions?',
    cameraPos: [0, 2.0, 9.2],
    cameraTarget: [0, 0.4, 0],
  },
];
