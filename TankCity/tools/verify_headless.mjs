import { PRG_ROM, CHR_ROM } from "../src/rom_data.js";
import { PPU } from "../src/ppu/ppu.js";
import { APU } from "../src/apu/apu.js";
import { Input, BUTTON } from "../src/input/input.js";
import { CPU } from "../src/cpu/cpu.js";
import { registerSubroutines } from "../src/cpu/recompiled.js";
import { liftBlockAt } from "../src/cpu/lifter.js";
import { applyRebrand } from "../src/rebrand/rebrand.js";
import { Cheats } from "../src/cheats/cheats.js";

applyRebrand(PRG_ROM);

const ppu = new PPU(CHR_ROM, "horizontal");
const apu = new APU();
const input = new Input();
const cheats = new Cheats();
const cpu = new CPU(PRG_ROM, ppu, apu, input);
registerSubroutines(cpu);

let dynamicLifted = 0;
cpu.onMissingBlock = (c, pc, bank) => {
  dynamicLifted++;
  return liftBlockAt(c.prg, c, pc, bank);
};

ppu.reset();
cpu.reset();

let audioNonZero = 0;
let startOamHash = 0;
let movedOamHash = 0;

function hashBytes(arr) {
  let h = 2166136261;
  for (let i = 0; i < arr.length; i++) {
    h ^= arr[i];
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

for (let f = 1; f <= 900; f++) {
  if (f >= 125 && f <= 130) input.state = (1 << BUTTON.START);
  else if (f >= 200 && f <= 205) input.state = (1 << BUTTON.START);
  else if (f >= 250 && f <= 255) input.state = (1 << BUTTON.START);
  else if (f >= 360 && f <= 500) input.state = (1 << BUTTON.UP) | (1 << BUTTON.A);
  else if (f >= 501 && f <= 650) input.state = (1 << BUTTON.RIGHT) | (1 << BUTTON.A);
  else if (f >= 651 && f <= 800) input.state = (1 << BUTTON.LEFT) | (1 << BUTTON.A);
  else input.state = 0;

  cpu.stepFrame();

  if (f === 360) startOamHash = hashBytes(ppu.oam);
  if (f === 650) movedOamHash = hashBytes(ppu.oam);

  let frameHasAudio = false;
  while (apu.readPos !== apu.writePos) {
    if (apu.buffer[apu.readPos] !== 0) frameHasAudio = true;
    apu.readPos = (apu.readPos + 1) & 8191;
  }
  if (frameHasAudio) audioNonZero++;
}

const hud = cheats.readHud(cpu);
const uniqueColors = new Set(ppu.frameBuffer).size;
const cyclesPerFrame = cpu.cycles / 900;

console.log(`900 frames completed.`);
console.log(`CPU cycles: ${cpu.cycles} (${cyclesPerFrame.toFixed(2)} cycles/frame)`);
console.log(`Dynamic blocks lifted: ${dynamicLifted}`);
console.log(`Unresolved jumps: ${cpu.unresolvedJumps.size}`);
console.log(`Unique colors in frame 900: ${uniqueColors}`);
console.log(`OAM changed on gameplay input: ${startOamHash !== movedOamHash}`);
console.log(`Frames with active APU audio: ${audioNonZero} / 900`);
console.log(`HUD at frame 900: stage=${hud.stage}, lives=${hud.lives}, score=${hud.score}`);

if (cpu.unresolvedJumps.size > 0) {
  console.error("Unresolved jump targets:", [...cpu.unresolvedJumps].map((a) => `0x${a.toString(16)}`));
  process.exit(1);
}
if (uniqueColors < 4 || startOamHash === movedOamHash) {
  console.error("Gameplay verification failed: screen or sprites static.");
  process.exit(1);
}
