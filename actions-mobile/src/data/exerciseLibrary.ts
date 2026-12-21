import type { ExerciseKind } from '../db/bodyTracking';

export type ExerciseGuide = {
  name: string;
  kind: ExerciseKind;
  target: string;
  howTo: string;
  posture: string;
  levels: {
    beginner: string;
    intermediate: string;
    advanced: string;
  };
  mistakes: string[];
};

const GUIDES: ExerciseGuide[] = [
  // Squats & Lower Body
  {
    name: 'Bodyweight squat',
    kind: 'bodyweight',
    target: 'Quads · Glutes · Core',
    howTo: 'Stand feet shoulder-width apart, toes slightly out. Sit hips back and down until thighs are near parallel, then press through whole feet to stand.',
    posture: 'Chest lifted, ribs stacked over pelvis, knees tracking over the middle toes.',
    levels: {
      beginner: 'Box squat to a chair or hold a doorframe for balance (2×8).',
      intermediate: 'Controlled full-depth squat with 2-second lower (3×12).',
      advanced: 'Pause squat at bottom or transition to split/pistol squat (4×15).',
    },
    mistakes: ['Heels lifting off the floor', 'Knees caving inward', 'Rounding lower back at the bottom'],
  },
  {
    name: 'Goblet squat',
    kind: 'strength',
    target: 'Quads · Glutes · Upper back',
    howTo: 'Hold a dumbbell or kettlebell vertically against your chest with elbows tucked down. Squat between your knees and drive up steadily.',
    posture: 'Elbows close to ribs, tall spine, brace lightly before descending.',
    levels: {
      beginner: 'Light weight, slow 3-second lower to comfortable depth (3×8).',
      intermediate: 'Moderate load with 1-second pause at the bottom (3×10).',
      advanced: 'Heavier load or 1.5-rep goblet squats (4×10).',
    },
    mistakes: ['Letting the weight pull shoulders forward', 'Shifting weight onto toes', 'Rushing the bottom rebound'],
  },
  {
    name: 'Barbell squat',
    kind: 'strength',
    target: 'Quads · Glutes · Back · Core',
    howTo: 'Rest bar across upper traps (or rear delts), unrack cleanly, brace your midsection, sit hips down and back, then stand smoothly.',
    posture: 'Neutral neck looking slightly forward-down, elbows under bar, full foot tripod planted.',
    levels: {
      beginner: 'Empty bar or light goblet progression to lock in depth (3×5).',
      intermediate: 'Controlled working sets with steady tempo (3–4×6–8).',
      advanced: 'Heavy paused squats or progressive top-set + back-off work.',
    },
    mistakes: ['Hips shooting up faster than chest', 'Unbraced lower back', 'Cutting depth unevenly'],
  },
  {
    name: 'Reverse lunge',
    kind: 'strength',
    target: 'Glutes · Quads · Balance',
    howTo: 'Step one foot back, lower back knee gently toward the floor keeping front shin tall, then drive through the front heel to return.',
    posture: 'Torso upright with slight forward lean, hips square pointing straight ahead.',
    levels: {
      beginner: 'Bodyweight stepping lightly next to a wall (2×6 per leg).',
      intermediate: 'Dumbbell reverse lunge at steady tempo (3×8–10 per leg).',
      advanced: 'Rear-foot elevated (Bulgarian) split squat or deficit reverse lunge.',
    },
    mistakes: ['Stepping onto a tightrope (too narrow)', 'Front knee collapsing inward', 'Slamming the back knee down'],
  },
  {
    name: 'Bulgarian split squat',
    kind: 'strength',
    target: 'Glutes · Quads · Hip stabilizers',
    howTo: 'Rest back toes on a bench behind you, walk front foot slightly forward, lower hips down and slightly back, then push smoothly through the front foot.',
    posture: 'Keep front heel glued, slight torso lean for glute bias, hips level.',
    levels: {
      beginner: 'Bodyweight or low step elevation (2×6 per leg).',
      intermediate: 'Dumbbells at sides, full controlled reps (3×8–10 per leg).',
      advanced: 'Front-foot elevated deficit or paused bottom reps.',
    },
    mistakes: ['Standing too close to the bench', 'Over-arching lower back', 'Pushing hard off the rear foot'],
  },
  {
    name: 'Romanian deadlift',
    kind: 'strength',
    target: 'Hamstrings · Glutes · Back',
    howTo: 'Hold weights close to your thighs with softly bent knees. Push hips straight back until you feel a strong hamstring stretch, then squeeze glutes to stand.',
    posture: 'Flat neutral spine, shoulders packed down and back, chin tucked in line with torso.',
    levels: {
      beginner: 'Dumbbell hip-hinge drill stopping just below knees (3×8).',
      intermediate: 'Barbell or dumbbell RDL to mid-shin with slow lower (3×8–10).',
      advanced: 'Single-leg RDL or heavier paused-stretch barbell RDL.',
    },
    mistakes: ['Bending into a squat instead of hinging hips', 'Weights drifting away from legs', 'Rounding the lower back past flexibility'],
  },
  {
    name: 'Conventional deadlift',
    kind: 'strength',
    target: 'Hamstrings · Glutes · Back · Grip',
    howTo: 'Stand with bar over mid-foot. Hinge down to grip just outside shins, pull slack out of the bar, brace hard, and push the floor away until tall.',
    posture: 'Lats squeezed ("oranges in armpits"), bar dragging close up shins, neutral head.',
    levels: {
      beginner: 'Trap-bar or elevated block pull to nail hinge mechanics (3×5).',
      intermediate: 'Floor pulls resetting brace between every rep (3–4×5).',
      advanced: 'Heavy strength cycles or controlled deficit pulls.',
    },
    mistakes: ['Jerking the bar off the floor', 'Squatting hips too low before pulling', 'Over-leaning back at lockout'],
  },
  {
    name: 'Glute bridge',
    kind: 'bodyweight',
    target: 'Glutes · Hamstrings',
    howTo: 'Lie on your back with knees bent and feet flat hip-width. Press through heels to lift hips until shoulders, hips, and knees align; squeeze for 1 second.',
    posture: 'Tuck ribs down gently so lower back stays neutral instead of arching.',
    levels: {
      beginner: 'Two-leg bodyweight bridge with 2-second top squeeze (3×10).',
      intermediate: 'Weighted bridge or single-leg elevated march (3×10–12).',
      advanced: 'Single-leg glute bridge or heavy barbell hip thrust.',
    },
    mistakes: ['Over-arching lower back at the top', 'Feet too far away (hamstring cramp)', 'Driving through toes'],
  },
  {
    name: 'Hip thrust',
    kind: 'strength',
    target: 'Glutes · Hamstrings',
    howTo: 'Rest upper back across a bench with knees bent and bar/dumbbell over hips. Drive through heels to extend hips fully, keeping shins vertical at the top.',
    posture: 'Chin slightly tucked, eyes forward, posterior pelvic tilt at lockout.',
    levels: {
      beginner: 'Bodyweight or light dumbbell thrust (3×10).',
      intermediate: 'Barbell hip thrust with padded bar and 1-sec hold (3×8–12).',
      advanced: 'Banded or heavier paused single-leg variations.',
    },
    mistakes: ['Looking up at ceiling and arching back', 'Feet too close/far from bench', 'Dropping weight fast without control'],
  },
  {
    name: 'Calf raise',
    kind: 'strength',
    target: 'Calves · Ankle stability',
    howTo: 'Stand tall on flat ground or a step edge. Rise high onto the balls of your feet, pause briefly at the top, and lower slowly into a stretch.',
    posture: 'Tall knees (or slight bend for soleus), straight ankle line without rolling out.',
    levels: {
      beginner: 'Two-leg flat-floor calf raises holding a wall (3×12).',
      intermediate: 'Step-edge slow eccentric raises with light weight (3×12–15).',
      advanced: 'Single-leg weighted calf raises with 2-second bottom pause.',
    },
    mistakes: ['Bouncing rapidly out of the bottom', 'Rolling weight onto pinky toes', 'Half range of motion'],
  },

  // Push / Chest / Shoulders
  {
    name: 'Push-up',
    kind: 'bodyweight',
    target: 'Chest · Triceps · Front delts · Core',
    howTo: 'Hands slightly wider than shoulders, body in one rigid line. Lower chest smoothly until just above the floor, then press back up to full lockout.',
    posture: 'Elbows angled ~35–45° from torso, glutes & abs braced, neutral neck.',
    levels: {
      beginner: 'Wall or elevated incline push-up on a bench/counter (3×8).',
      intermediate: 'Clean full-range floor push-ups with 1-sec pause (3×10–15).',
      advanced: 'Archer, diamond, weighted, or tempo ring push-ups.',
    },
    mistakes: ['Hips sagging toward the floor', 'Elbows flaring wide at 90°', 'Head jutting forward before chest'],
  },
  {
    name: 'Incline push-up',
    kind: 'bodyweight',
    target: 'Chest · Triceps · Core',
    howTo: 'Place hands on a sturdy bench, box, or wall. Lower chest straight to the edge keeping your body rigid from head to heels, then press tall.',
    posture: 'Straight body line, shoulders away from ears, braced midsection.',
    levels: {
      beginner: 'High counter or wall angle (3×10).',
      intermediate: 'Waist-height bench lowering slowly (3×12).',
      advanced: 'Low step incline graduating directly to full floor push-ups.',
    },
    mistakes: ['Piking hips upward', 'Shrugging shoulders toward ears', 'Rushing shallow reps'],
  },
  {
    name: 'Knee push-up',
    kind: 'bodyweight',
    target: 'Chest · Triceps · Core',
    howTo: 'Form a straight line from knees to head with hands under shoulders. Lower chest cleanly between thumbs and press up fully.',
    posture: 'Hips extended (not bent in tabletop), ribs gently tucked.',
    levels: {
      beginner: 'Slow lowered reps with short range (2×8).',
      intermediate: 'Full chest touch with steady 2-sec lower (3×10).',
      advanced: 'Gradually move to incline or eccentric full push-ups.',
    },
    mistakes: ['Sitting hips back into a box shape', 'Letting lower back sway', 'Flaring elbows straight out'],
  },
  {
    name: 'Diamond push-up',
    kind: 'bodyweight',
    target: 'Triceps · Inner chest · Core',
    howTo: 'Bring thumbs and index fingers close beneath your chest. Lower smoothly with elbows tracking close to ribs, then press strongly through palms.',
    posture: 'Rigid plank line, wrists comfortable (widen slightly if strained).',
    levels: {
      beginner: 'Close-grip incline push-up (3×8).',
      intermediate: 'Close-grip or knee diamond push-up (3×8–10).',
      advanced: 'Full floor diamond with slow 3-sec descent.',
    },
    mistakes: ['Flaring elbows outward', 'Painful wrist angle (open hands slightly)', 'Short half-lockout reps'],
  },
  {
    name: 'Barbell bench press',
    kind: 'strength',
    target: 'Chest · Front delts · Triceps',
    howTo: 'Lie with eyes under the bar, feet planted firmly. Squeeze shoulder blades together, lower bar with control to mid/lower chest, then press up and slightly back.',
    posture: 'Gentle natural upper-back arch, shoulders pinned down, wrists stacked over elbows.',
    levels: {
      beginner: 'Dumbbell press or empty bar learning the bar path (3×6).',
      intermediate: 'Full-range paused-touch working sets (3–4×6–8).',
      advanced: 'Periodized barbell progression with tempo or spotter work.',
    },
    mistakes: ['Bouncing bar off the chest', 'Flaring elbows too wide', 'Lifting hips off the bench'],
  },
  {
    name: 'Dumbbell bench press',
    kind: 'strength',
    target: 'Chest · Front delts · Triceps',
    howTo: 'Hold dumbbells above chest, lower elbows smoothly just below bench height at ~45°, and press back up gently converging without clanging weights.',
    posture: 'Shoulder blades tucked back, wrists straight, feet firmly planted.',
    levels: {
      beginner: 'Light weight mastering symmetric depth (3×8).',
      intermediate: 'Controlled tempo with 1-sec bottom pause (3×8–12).',
      advanced: 'Heavy progressive sets or single-arm stability press.',
    },
    mistakes: ['Letting dumbbells drift wide over shoulders', 'Hyperextending wrists backward', 'Cutting range short'],
  },
  {
    name: 'Overhead press',
    kind: 'strength',
    target: 'Shoulders · Triceps · Upper back · Core',
    howTo: 'Start bar/dumbbells at front shoulder level. Brace glutes and core, press straight overhead moving head slightly through as the weight clears your forehead.',
    posture: 'Ribs down, glutes squeezed tight so lower back stays stacked and neutral.',
    levels: {
      beginner: 'Seated dumbbell press for stability (3×8).',
      intermediate: 'Standing strict barbell or dumbbell press (3×6–8).',
      advanced: 'Heavier strict press cycles or Z-press.',
    },
    mistakes: ['Leaning far back into a lower-back arch', 'Pressing forward away from ears', 'Flaring elbows behind torso'],
  },
  {
    name: 'Dumbbell shoulder press',
    kind: 'strength',
    target: 'Shoulders · Triceps',
    howTo: 'Hold dumbbells just outside shoulders with palms slightly angled in (~30°). Press up smoothly until biceps align near ears, then lower with control.',
    posture: 'Tall stacked torso, abs braced, shoulders staying down away from ears at start.',
    levels: {
      beginner: 'Seated with back support, light control reps (3×8).',
      intermediate: 'Standing strict reps (3×8–12).',
      advanced: 'Alternating or heavy single-arm overhead press.',
    },
    mistakes: ['Shrugging neck mid-press', 'Banging weights overhead', 'Over-arching lower back'],
  },
  {
    name: 'Lateral raise',
    kind: 'strength',
    target: 'Side delts',
    howTo: 'With slight elbow bend, lift light dumbbells slightly forward of your sides (~20–30°) up to shoulder height, then lower slowly over 2–3 seconds.',
    posture: 'Quiet torso without swinging, shoulders depressed instead of shrugging.',
    levels: {
      beginner: 'Very light weights focusing purely on smooth side lift (3×12).',
      intermediate: 'Controlled reps with 1-sec top hold (3×12–15).',
      advanced: 'Cable or leaning single-arm lateral raises.',
    },
    mistakes: ['Swinging hips for momentum', 'Shrugging traps at the top', 'Going too heavy too soon'],
  },

  // Pull / Back / Arms
  {
    name: 'One-arm dumbbell row',
    kind: 'strength',
    target: 'Lats · Mid-back · Biceps · Core',
    howTo: 'Brace one hand and knee on a bench (or hand on thigh). Let the dumbbell hang long, then drive elbow smoothly back toward your hip pocket.',
    posture: 'Flat square back, no twisting torso to heave the weight.',
    levels: {
      beginner: 'Supported bench row with light weight and pause (3×8–10).',
      intermediate: 'Controlled full-stretch row pulling to hip (3×10–12).',
      advanced: 'Heavy strict Kroc rows or unsupported staggered stance.',
    },
    mistakes: ['Pulling straight up to the chest (bicep/trap dominant)', 'Yanking with trunk rotation', 'Skipping the bottom stretch'],
  },
  {
    name: 'Lat pulldown',
    kind: 'strength',
    target: 'Lats · Upper back · Biceps',
    howTo: 'Grip bar slightly wider than shoulders. Sit tall with slight lean back, pull elbows down toward ribs bringing bar to upper chest, then control the return.',
    posture: 'Chest proud, shoulders pulled down away from ears before bending elbows.',
    levels: {
      beginner: 'Moderate weight learning shoulder-blade depression (3×10).',
      intermediate: 'Full stretch top, pause on upper chest (3×10–12).',
      advanced: 'Slow eccentric sets or transitioning to assisted/full pull-ups.',
    },
    mistakes: ['Leaning way back into a row', 'Pulling behind the neck', 'Letting shoulders snap up uncontrolled'],
  },
  {
    name: 'Pull-up',
    kind: 'bodyweight',
    target: 'Lats · Upper back · Biceps · Grip',
    howTo: 'Hang fully with straight arms and shoulders gently packed. Pull elbows down and chest toward the bar until chin clears cleanly, then lower all the way down.',
    posture: 'Hollow braced core, minimal leg swing, chest angled softly up.',
    levels: {
      beginner: 'Dead hangs + eccentric 4-second lowers or band-assisted (3×4–5).',
      intermediate: 'Strict full-range bodyweight pull-ups (3×5–8).',
      advanced: 'Weighted pull-ups, chest-to-bar, or L-sit pull-ups.',
    },
    mistakes: ['Half-reps not extending arms at bottom', 'Kicking legs/kipping on strict reps', 'Craning chin sharply over bar'],
  },
  {
    name: 'Assisted pull-up',
    kind: 'bodyweight',
    target: 'Lats · Upper back · Biceps',
    howTo: 'Use a resistance band or counterweight machine. Start from an active hang, pull chest cleanly toward the bar, and lower under steady control.',
    posture: 'Avoid shrugging; keep core tight without swinging.',
    levels: {
      beginner: 'Heavy band or generous assistance (3×6–8).',
      intermediate: 'Light band focusing on top pause (3×8).',
      advanced: 'Unassisted negatives progressing to first strict pull-up.',
    },
    mistakes: ['Letting the band bounce you up', 'Leaving shoulders hunched at bottom', 'Rushing the lowering phase'],
  },
  {
    name: 'Dumbbell curl',
    kind: 'strength',
    target: 'Biceps · Forearms',
    howTo: 'Stand tall with elbows tucked near sides. Curl dumbbells up smoothly keeping upper arms still, squeeze at top, and lower all the way down.',
    posture: 'No rocking back; wrists stay straight and neutral.',
    levels: {
      beginner: 'Light alternating curls (3×10).',
      intermediate: 'Simultaneous slow eccentric curls (3×10–12).',
      advanced: 'Incline bench curls for deep stretch.',
    },
    mistakes: ['Swinging hips to launch weights', 'Forward elbow drift taking load off biceps', 'Stopping short of full extension'],
  },

  // Core / Holds
  {
    name: 'Plank',
    kind: 'bodyweight',
    target: 'Deep core · Shoulders · Glutes',
    howTo: 'Rest forearms directly under shoulders, step feet back into a straight line, lightly squeeze glutes and push floor away with elbows.',
    posture: 'Straight head-to-heel line, neck long looking between forearms, steady breathing.',
    levels: {
      beginner: 'Knee or incline plank (3×20–30 sec).',
      intermediate: 'Solid forearm plank with active brace (3×45–60 sec).',
      advanced: 'Long-lever RKC plank, single-leg, or side/weighted plank.',
    },
    mistakes: ['Lower back sagging down', 'Hips hiked high into a tent', 'Holding your breath'],
  },
  {
    name: 'Side plank',
    kind: 'bodyweight',
    target: 'Obliques · Lateral hip · Shoulder',
    howTo: 'Stack elbow directly beneath shoulder, lift hips into a straight diagonal line from head to feet, and breathe evenly.',
    posture: 'Chest open forward, top hip stacked directly over bottom hip.',
    levels: {
      beginner: 'Bent-knee side plank (2×20 sec per side).',
      intermediate: 'Full straight-leg side plank (3×30–45 sec per side).',
      advanced: 'Top-leg raise or star/Copenhagen side plank.',
    },
    mistakes: ['Hips dropping toward the floor', 'Top shoulder rolling forward', 'Elbow placed too far out'],
  },
  {
    name: 'Dead bug',
    kind: 'bodyweight',
    target: 'Deep core · Coordination',
    howTo: 'Lie on your back with arms straight up and knees bent 90°. Slowly extend opposite arm and leg close to the floor while keeping lower back pressed gently down.',
    posture: 'Steady exhale on extension; ribcage anchored down.',
    levels: {
      beginner: 'Heel taps only keeping arms still (2×6 per side).',
      intermediate: 'Full opposite arm & leg slow control (3×8 per side).',
      advanced: 'Lightly weighted or band-resisted dead bugs.',
    },
    mistakes: ['Lower back arching up off the mat', 'Rushing limbs wildly', 'Forgetting to breathe'],
  },
  {
    name: 'Bird dog',
    kind: 'bodyweight',
    target: 'Lower back stability · Core · Glutes',
    howTo: 'Start on hands and knees. Reach opposite arm forward and leg straight back until parallel with floor, pause 2 seconds, then return softly.',
    posture: 'Hips stay level (imagine balancing a cup on your low back), neck neutral.',
    levels: {
      beginner: 'Extend leg only or arm only (2×6 per side).',
      intermediate: 'Full reach with 2-sec crisp hold (3×8 per side).',
      advanced: 'Elbow-to-knee crunch in center or hovering knees slightly.',
    },
    mistakes: ['Kicking the leg high and arching lower back', 'Rotating hips open', 'Looking straight up'],
  },

  // Cardio / Conditioning
  {
    name: 'Brisk walk',
    kind: 'cardio',
    target: 'Aerobic base · Recovery · Joints',
    howTo: 'Walk at a purposeful pace where breathing rises slightly but you can still hold a full conversation.',
    posture: 'Tall head, relaxed shoulders, natural arm swing, smooth heel-to-toe roll.',
    levels: {
      beginner: '10–15 minutes flat route after a meal or work.',
      intermediate: '30–40 minutes brisk continuous pace.',
      advanced: 'Incline treadmill, hilly route, or light rucking.',
    },
    mistakes: ['Staring down at phone (rounded neck)', 'Overstriding awkwardly', 'Going too fast to recover easily'],
  },
  {
    name: 'Easy jog',
    kind: 'cardio',
    target: 'Cardio endurance · Mood',
    howTo: 'Keep effort conversational ("talk test" — speak in short sentences). Take soft, quick steps landing beneath your hips.',
    posture: 'Tall relaxed posture with gentle forward lean from ankles.',
    levels: {
      beginner: 'Run/walk intervals (e.g. 1 min jog, 2 min walk × 6).',
      intermediate: '20–30 minutes continuous easy pace.',
      advanced: '45–60 minute aerobic base runs 3–4×/week.',
    },
    mistakes: ['Starting too fast (turning easy runs into races)', 'Heavy loud heel strikes', 'Tense hunched shoulders'],
  },
  {
    name: 'Running',
    kind: 'cardio',
    target: 'Cardio · Endurance · Speed',
    howTo: 'Warm up with 5 minutes of brisk walking before picking up pace. Match effort to the day: easy most days, steady/hard occasionally.',
    posture: 'Compact arm swing forward-back (not across chest), relaxed hands, steady cadence.',
    levels: {
      beginner: 'Build to continuous 2–3 km comfortably.',
      intermediate: 'Consistent 5–10 km runs mixing easy & tempo days.',
      advanced: 'Structured long runs + interval sessions toward half/full marathon.',
    },
    mistakes: ['Running every session hard', 'Increasing weekly km too suddenly', 'Skipping warm-up/cool-down'],
  },
  {
    name: 'Outdoor cycling',
    kind: 'cardio',
    target: 'Legs · Low-impact cardio',
    howTo: 'Use a smooth steady cadence (75–90 rpm) shifting gears early on climbs instead of grinding heavy pedals.',
    posture: 'Relaxed grip, slight elbow bend, seat high enough for a soft knee bend at bottom.',
    levels: {
      beginner: '20 min flat easy ride focusing on comfort.',
      intermediate: '40–60 min aerobic ride with gentle rolling hills.',
      advanced: 'Structured intervals or longer 90+ min endurance rides.',
    },
    mistakes: ['Saddle set too low (knee strain)', 'Mashing too hard a gear', 'Locking elbows rigid'],
  },
  {
    name: 'Swimming',
    kind: 'cardio',
    target: 'Full-body cardio · Mobility',
    howTo: 'Stay long and horizontal, exhaling steadily underwater so inhaling takes one calm breath to the side.',
    posture: 'Neutral head looking down at pool floor, gentle kick from hips.',
    levels: {
      beginner: 'Easy laps resting 20–30 sec between each length.',
      intermediate: '20–30 min steady continuous or mixed-stroke sets.',
      advanced: 'Structured pace repeats and distance sets.',
    },
    mistakes: ['Lifting head straight forward (hips sink)', 'Holding breath underwater', 'Kicking frantically from knees'],
  },
  {
    name: 'Jump rope',
    kind: 'cardio',
    target: 'Conditioning · Calves · Coordination',
    howTo: 'Keep elbows tucked close to sides and spin rope mostly from the wrists. Take small, light hops just high enough for the rope.',
    posture: 'Tall chest, soft knees, landing quietly on balls of feet.',
    levels: {
      beginner: '20 sec jump / 40 sec rest × 6 rounds.',
      intermediate: '1 min jump / 30 sec rest × 6–8 rounds.',
      advanced: '3-minute boxer rounds mixing footwork or double-unders.',
    },
    mistakes: ['Jumping far too high', 'Swinging huge wide arms', 'Landing stiff-legged on heels'],
  },
  {
    name: 'Hiking',
    kind: 'cardio',
    target: 'Legs · Endurance · Outdoors',
    howTo: 'Shorten your stride on steep climbs to save energy and step deliberately on descents with controlled knees.',
    posture: 'Relaxed shoulders, pack waist belt snug, steady breathing rhythm.',
    levels: {
      beginner: '30–45 min rolling local trail.',
      intermediate: '60–90 min trail with moderate elevation.',
      advanced: 'Multi-hour steeper hikes with pack weight.',
    },
    mistakes: ['Charging uphill too fast early', 'Locking knees going downhill', 'Under-hydrating'],
  },
];

const GUIDE_MAP = new Map(GUIDES.map(guide => [guide.name.toLocaleLowerCase(), guide]));

export function getExerciseGuide(name: string, fallbackKind: ExerciseKind): ExerciseGuide {
  const key = name.trim().toLocaleLowerCase();
  const exact = GUIDE_MAP.get(key);
  if (exact) return exact;

  // Soft partial match for custom variants like "Barbell back squat" or "Morning walk"
  const fuzzy = GUIDES.find(guide =>
    key && (key.includes(guide.name.toLocaleLowerCase()) || guide.name.toLocaleLowerCase().includes(key)),
  );
  if (fuzzy) return { ...fuzzy, name: name.trim() || fuzzy.name };

  if (fallbackKind === 'cardio') {
    return {
      name: name.trim() || 'Cardio movement',
      kind: 'cardio',
      target: 'Heart · Lungs · Endurance',
      howTo: 'Warm up gently for 3–5 minutes, then settle into a steady rhythm you can breathe comfortably through.',
      posture: 'Stay tall and relaxed through the neck, jaw, and shoulders.',
      levels: {
        beginner: '10–15 minutes at an easy conversational pace.',
        intermediate: '25–40 minutes steady aerobic work.',
        advanced: 'Structured longer sessions or interval blocks.',
      },
      mistakes: ['Going all-out in the first 2 minutes', 'Skipping a calm cool-down', 'Ignoring joint discomfort'],
    };
  }

  if (fallbackKind === 'bodyweight') {
    return {
      name: name.trim() || 'Bodyweight movement',
      kind: 'bodyweight',
      target: 'Control · Stability · Mobility',
      howTo: 'Move through a comfortable, controlled range without rushing. Pause cleanly at the hardest position.',
      posture: 'Keep ribs gently stacked over pelvis and breathe smoothly throughout.',
      levels: {
        beginner: 'Short clean sets or elevated/assisted variation.',
        intermediate: 'Full controlled range with steady tempo (3×8–12).',
        advanced: 'Slow negatives, bottom pauses, or unilateral variations.',
      },
      mistakes: ['Using momentum to rush reps', 'Holding your breath', 'Sacrificing range for extra reps'],
    };
  }

  return {
    name: name.trim() || 'Strength movement',
    kind: 'strength',
    target: 'Strength · Control',
    howTo: 'Set your base first, brace lightly before moving, lower under smooth control (2–3 sec), and drive cleanly back up.',
    posture: 'Neutral spine, shoulders packed away from ears, joints aligned smoothly over your load.',
    levels: {
      beginner: 'Light load mastering crisp, repeatable form (2–3×8).',
      intermediate: 'Challenging working sets leaving 1–3 solid reps in reserve (3×8–10).',
      advanced: 'Progressive overload across weeks with strict tempo.',
    },
    mistakes: ['Loading too heavy before mastering the pattern', 'Bouncing out of the bottom', 'Losing trunk brace mid-rep'],
  };
}
