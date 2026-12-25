/**
 * What the commentators say. {bat} faces, {bowl} bowls, {field} takes the catch or throws, {out} is the man
 * who has to go and {score} what he made. Exclamation marks are kept for wickets, sixes and the winning hit.
 */
export interface Set {
  any: readonly string[];
  pace?: readonly string[];
  spin?: readonly string[];
  leg?: readonly string[];
  off?: readonly string[];
  left?: readonly string[];
  newBall?: readonly string[];
  middle?: readonly string[];
  death?: readonly string[];
}

export const DOT: Set = {
  any: [
    "{bat} finds cover, and there is no run.",
    "Straight to the man at point.",
    "{bat} works it to midwicket, but it is fielded cleanly.",
    "Defended back down the pitch.",
    "Good length from {bowl}, and {bat} can only block.",
    "{bat} swings and connects with nothing.",
    "Pushed to mid-off. They think about one and stay put.",
    "{bowl} wins that one. Tight line, nowhere to hit it.",
    "Off the inside edge and into the pads.",
    "{bat} mistimes it, and it dribbles to the bowler.",
  ],
  pace: [
    "Back of a length and climbing. {bat} rides it.",
    "{bowl} hits the deck hard and {bat} is beaten outside off.",
    "Short ball, and {bat} ducks under it.",
    "Past the outside edge. {bat} has a look at the pitch.",
    "Full and straight from {bowl}, dug out to mid-on.",
  ],
  spin: [
    "Flat and quick from {bowl}. {bat} is stuck on the crease.",
    "Tossed up outside off, and {bat} leaves the drive alone.",
    "It turns past the bat. The keeper takes it by the bails.",
    "{bat} sweeps and misses. It hits him outside the line.",
    "{bat} comes down the track, is not quite there, and pats it back.",
  ],
  leg: ["{bat} does not pick the googly.", "{bowl} rips the leg break past the edge."],
  off: ["{bowl} drifts it in and {bat} tucks it straight to short fine leg."],
  left: ["{bowl} fires in the arm ball and {bat} jams down on it."],
  newBall: [
    "{bowl} gets it to nip away. {bat} plays inside the line.",
    "A hint of swing, and {bat} lets it go.",
    "{bat} drives on the up, straight to extra cover inside the ring.",
  ],
  death: [
    "The yorker, right on the money. {bat} can only jam it out.",
    "Slower ball. {bat} is through the shot far too early.",
    "Wide yorker, inside the line, and {bat} cannot reach it.",
    "A dot at this stage is worth a boundary to the fielding side.",
  ],
};

export const FIRST_DOT: readonly string[] = [
  "{bat} is in, and starts by watching one go by.",
  "First ball to {bat}, and he gets right behind it.",
  "{bat} takes guard and plays the first one with a straight bat.",
  "{bowl} greets {bat} with a good one. No run.",
];

export const OFF_THE_MARK: readonly string[] = ["{bat} is off the mark first ball with a push into the covers.", "{bat} nudges his first ball square and gets going."];

export const ONE: Set = {
  any: [
    "{bat} pushes to long-on for a single.",
    "Worked off the pads to deep square leg. One.",
    "Dropped into the covers, and they run it well.",
    "{bat} opens the face and takes one to third man.",
    "Driven to long-off, just the single.",
    "Tucked round the corner for one.",
    "{bat} punches it to deep cover and strolls through.",
    "A thick inside edge, but it gets them a run.",
    "Tapped to mid-on, and {bat} is quick to call.",
    "{bat} pulls it along the ground to the man in the deep.",
  ],
  pace: [
    "Back of a length from {bowl}, ridden down to third man for one.",
    "{bat} shuffles across and flicks it to fine leg.",
    "Short and at the body. {bat} fends it square and they cross.",
  ],
  spin: [
    "{bat} uses his feet and hits it down the ground for one.",
    "Swept to deep backward square. One.",
    "{bat} goes deep in the crease and works {bowl} into the leg side.",
    "Eased with the turn to long-on.",
  ],
  leg: ["{bat} reads the googly late but gets it away for a single."],
  middle: ["Easy single into the gap. {bat} is happy to turn the strike over.", "The field is back, and {bat} takes what is on offer."],
  death: ["Yorker, squeezed out to long-on for one.", "{bowl} keeps it full and wide, and {bat} can only slice a single.", "Slower ball, dragged to deep midwicket. {bowl} will take that."],
};

export const TWO: Set = {
  any: [
    "Into the gap at deep midwicket, and they come back for two.",
    "{bat} places it wide of long-off. Two.",
    "Clipped behind square, and the running is sharp. Two more.",
    "Driven through the covers, cut off by a good stop in the deep. Two.",
    "Chipped over the infield, and it lands safely. They pick up a couple.",
    "{bat} turns blind for the second and makes it comfortably.",
    "Sliced over point, and it plugs before the rope. Two.",
    "Pulled in front of square. The sweeper gets round to save two.",
  ],
  spin: ["Reverse-swept, fine of the man, and that is two.", "{bat} makes room and cuts {bowl} away for a couple."],
  death: ["Hard hands, hard running. {bat} pinches a second.", "Dug out into the leg side, and they push the fielder for two."],
};

export const THREE: readonly string[] = [
  "Timed through extra cover, hauled in just short. Three.",
  "Flicked into the big gap at midwicket, and they run three.",
  "The outfielder dives and drags it back. He has saved one, but they get three.",
];

export const FOUR: Set = {
  any: [
    "{bat} leans into the drive and it races through cover. Four.",
    "Too straight, and {bat} whips it through midwicket for four.",
    "Width from {bowl}, and {bat} slaps it past point. Four.",
    "Up and over the infield, one bounce and into the rope.",
    "{bat} finds the gap at extra cover. Nobody moves. Four.",
    "Cut hard, and it beats the sweeper. Four more.",
    "Straight back past {bowl} and away to the boundary.",
    "Off the edge, wide of the keeper, and it runs away for four.",
    "Lofted over mid-off. No need to run for that.",
    "{bat} picks the length early and pulls it to the rope.",
    "Glanced fine, and there is nobody down there. Four.",
  ],
  pace: ["{bat} uses {bowl}'s pace and guides it past short third for four.", "Short, and it sits up. {bat} swivels and pulls it for four.", "Overpitched, and {bat} punches it down the ground."],
  spin: ["{bat} gets down and sweeps {bowl} fine for four.", "Dragged down short, and {bat} rocks back to cut it away.", "{bat} dances down and drives through mid-on. Four.", "Reverse sweep, middled, and it beats short third."],
  leg: ["He picks the googly out of the hand, and it goes through midwicket for four."],
  newBall: ["The new ball flies off the bat, past mid-off and away.", "Full, swinging, and driven beautifully on the up. Four."],
  death: ["{bat} makes room and carves it over backward point for four.", "Missed yorker, low full toss, and {bat} drills it to the rope.", "Ramped over the keeper's head. Cheeky, and worth four."],
};

export const SIX: Set = {
  any: [
    "{bat} clears the front leg and sends it over long-on. Six!",
    "High, long and into the second tier. {bat} knew it straight away.",
    "Picked up off the pads and over deep square leg for six!",
    "{bat} goes straight, and {bowl} watches it sail over his head. Six.",
    "Slog over cow corner, right out of the middle. Six!",
    "Over extra cover, on the up, for six. That is a proper shot.",
    "In the slot, and {bat} does not miss out. Six runs.",
    "It hangs in the air, the man goes back, and it lands ten rows behind him. Six!",
    "Flat and hard over deep midwicket. Six more.",
    "{bat} gets under it and gets all of it. Six!",
  ],
  pace: ["Short from {bowl}, and {bat} hooks it into the crowd. Six!", "{bat} upper-cuts it over third man, all the way.", "On a length, and {bat} hits through the line over long-off. Six."],
  spin: ["Down the pitch comes {bat}, and {bowl} goes over the sightscreen. Six!", "Slog sweep, clean as you like, into the stand at midwicket. Six.", "{bowl} gives it air, and {bat} gives it a good deal more. Six!"],
  leg: ["The leg break is too full, and {bat} hits it with the spin over long-on. Six!"],
  newBall: ["Only two men out, and {bat} goes over the top of both of them. Six!"],
  death: ["Slower ball, and {bat} waits for it. Six over long-on!", "{bowl} misses the yorker by a foot, and it disappears for six.", "{bat} stays deep in the crease and heaves it over midwicket. Six!"],
};

export const CAUGHT: Set = {
  any: [
    "In the air, and {field} is underneath it. Gone!",
    "{out} picks out {field} in the deep.",
    "Skied! {field} settles, waits, and holds on.",
    "{out} goes for one too many, and {field} takes the catch.",
    "Straight down {field}'s throat. {bowl} has his man!",
    "{field} runs in, dives forward and takes it inches off the grass!",
    "Toe-ended, and {field} hardly has to move.",
    "{out} holes out to {field}, made {score}.",
    "{field} takes it on the rope, checks his feet, and that is out!",
  ],
  pace: ["Hurried by the pace, {out} spoons it to {field}.", "Top edge off the short ball, and {field} calls for it. Out!", "{out} chases a wide one and slices it to {field}."],
  spin: ["Through the shot early, and {field} takes it at long-on. {bowl} did him in the flight.", "{out} slog-sweeps and finds {field}. Out!", "Beaten in the air, {out} chips it to {field}."],
  newBall: ["The drive is on, the ball moves, and {field} pouches the edge!", "{out} tries to go over the ring and only finds {field}."],
  death: ["The slower ball does the trick. {field} takes the skier.", "{out} has to go for it, and {field} is waiting in the deep."],
};

export const CAUGHT_BEHIND: readonly string[] = [
  "A feather through to {field}. {out} is gone!",
  "Thin edge, and {field} does the rest behind the stumps.",
  "{bowl} finds the edge, and {field} dives to his right to take it!",
  "{out} fishes outside off and nicks it to {field}.",
  "Up it goes off the top edge, and {field} runs back with the gloves on to claim it.",
];

export const FIRST_BALL: readonly string[] = ["First ball! {out} hits it straight to {field} and has to turn around."];

export const BOWLED: Set = {
  any: [
    "Bowled him! {bowl} goes through the gate.",
    "{out} misses, {bowl} hits. The stumps are a mess.",
    "Heaves across the line, and the leg stump is out of the ground!",
    "Dragged on! {out} cannot believe it.",
    "Through him, and the bails light up. {out} made {score}.",
  ],
  pace: ["{bowl} knocks back the off stump. Too quick!", "It nips back, beats the inside edge and takes the top of middle!"],
  spin: ["It turns, it beats the bat, and it hits off stump!", "{out} goes back when he should have gone forward, and {bowl} bowls him."],
  leg: ["The googly! {out} had no idea, and he is bowled."],
  left: ["The arm ball skids on and bowls him!"],
  death: ["Yorker! Base of middle stump. Nobody is keeping that out.", "{out} makes room, {bowl} follows him, and the stumps go everywhere!"],
};

export const LBW: Set = {
  any: [
    "Trapped in front! Up goes the finger.",
    "{bowl} appeals, the umpire agrees, and {out} has to go.",
    "Struck on the pad, dead in front. {out} does not even ask for the review.",
    "Reviewed, and it is three reds. {out} is lbw.",
  ],
  pace: ["It swings back late and pins {out} on the shin. Out!"],
  spin: ["{out} misses the sweep, and it is hitting middle. Out!", "It skids on, {out} plays across it, and that is plumb."],
};

export const RUN_OUT: readonly string[] = [
  "Terrible mix-up! {field} has all the time in the world, and {out} is run out.",
  "Yes, no, sorry. {out} is short, and {field} throws down the stumps.",
  "Direct hit from {field}! {out} is well out of his ground.",
  "They go for a single that was never there. {field} is on to it, and {out} is gone.",
  "{field} swoops, throws, and {out} is a yard short!",
];
export const RUN_OUT_SECOND: readonly string[] = [
  "They want a second, and {field}'s throw is too good. {out} is run out going back.",
  "One is easy, two is greedy. {field} finds the stumps, and {out} has to go.",
  "Bullet throw from {field}! {out} dives, but he is short coming back for two.",
];
export const STUMPED: readonly string[] = [
  "Down the track, past the bat, and {field} whips off the bails!",
  "{out} is beaten in the flight, and {field} does the rest. Stumped.",
  "{bowl} sees him coming and drags it wide. {field} completes the stumping!",
  "The back foot lifts for a moment, and that is all {field} needs.",
];
export const RETURN_CATCH: readonly string[] = [
  "Chipped back, and {bowl} holds on in his follow-through!",
  "{bowl} sticks out a hand, and it stays there. Caught and bowled!",
  "Hit hard, but straight back at {bowl}, who takes it low down.",
];
export const HIT_WICKET: readonly string[] = ["{out} goes too deep and treads on his own stumps! Hit wicket.", "The bails are off, and it was the bat that did it. {out} is out hit wicket."];

export const WIDE: Set = {
  any: ["Down the leg side. Wide.", "{bowl} strays too far outside off, and the arms go out.", "Wide. That is a free run and another go.", "Sprayed down leg, and the keeper does well to stop it. Wide."],
  spin: ["Too much turn, too far down leg. Wide."],
  death: ["{bowl} goes for the wide yorker and overdoes it. Wide.", "Just the wrong side of the tramline. Wide."],
};
export const WIDE_RUN: readonly string[] = ["Wide, and it squirts away from the keeper. They run one as well.", "Wide down leg, a fumble behind, and they steal another."];
export const WIDE_FOUR: readonly string[] = ["Wide, past the keeper and all the way to the rope. Five of them.", "Way down leg, and nobody is stopping that. Five wides."];
export const NOBALL: readonly string[] = ["{bowl} has overstepped. No-ball, and a free hit to come.", "The siren goes. No-ball, and {bat} will have a free swing at the next one.", "Front foot over the line from {bowl}. Free hit next."];
export const NOBALL_HIT: readonly string[] = ["No-ball, and {bat} puts it away for a boundary too. Free hit to follow.", "{bowl} oversteps and gets hit to the rope. It could hardly be worse, and there is a free hit coming."];
export const FREE_HIT_SAVED: readonly string[] = ["Free hit, but {bowl} nails the yorker and gets away with it.", "{bat} swings hard at the free hit and does not get hold of it.", "The free hit goes to waste. {bowl} will be relieved."];
export const BYE: readonly string[] = ["Past everything, and they sneak a bye.", "It beats the bat and the keeper, and they scamper through."];
export const BYE_FOUR: readonly string[] = ["Beats the bat, beats the keeper, and runs away for four byes."];
export const LEGBYE: readonly string[] = ["Off the pad and into the leg side for a leg bye.", "It hits the thigh pad, and they take a leg bye.", "A shout for lbw, but it was going down, and they run a leg bye.", "Clips the pad and drops short of the fielder. Leg bye."];
export const LEGBYE_FOUR: readonly string[] = ["Off the pads, fine, and down to the rope. Four leg byes.", "It flicks the pad and beats fine leg. Four, but none to {bat}."];
