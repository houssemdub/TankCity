// Hardware & Game-Genie Cheats for TankCity (Battle City NES, NROM-128)
// Verified Battle City (Japan) RAM addresses:
// - $0015..$001B: Player 1 Score (7 unpacked decimal digits, MSD at $0015)
// - $0051: Player 1 Lives (3 at start, 0 on game over)
// - $006F: Enemy Freeze (Clock) timer (> 0 freezes all enemy tanks)
// - $0085: Current Stage (1..35)
// - $0090/$0098: Player 1 X/Y position (non-zero during active stage)
// - $00A8: Player 1 Helmet Shield (Invincibility) timer

export class Cheats {
  constructor() {
    this.godMode = false;
    this.infiniteLives = false;
    this.freezeEnemies = false;
    this._hookedCpu = null;
  }

  attachCpu(cpu) {
    this._hookedCpu = cpu;
  }

  isInGame(cpu) {
    return Boolean(cpu && cpu.ram[0x85] >= 1 && cpu.ram[0x51] > 0);
  }

  grant30Lives(cpu) {
    if (!cpu || !this.isInGame(cpu)) return false;
    cpu.ram[0x51] = 30;
    return true;
  }

  apply(cpu) {
    if (!cpu) return;
    if (this._hookedCpu !== cpu) this.attachCpu(cpu);
    if (!this.isInGame(cpu)) return;

    // Keep Helmet Shield active during gameplay
    if (this.godMode && cpu.ram[0xA8] < 32) {
      cpu.ram[0xA8] = 64;
    }

    // Lock minimum lives at 9
    if (this.infiniteLives && cpu.ram[0x51] < 9) {
      cpu.ram[0x51] = 9;
    }

    // Keep Clock Freeze timer active
    if (this.freezeEnemies && cpu.ram[0x6F] < 32) {
      cpu.ram[0x6F] = 128;
    }
  }

  readHud(cpu) {
    if (!cpu) return { score: 0, lives: 0, stage: 1 };
    const inGame = this.isInGame(cpu);
    let score = 0;
    for (let i = 0; i < 7; i++) {
      const d = cpu.ram[0x15 + i];
      if (d <= 9) score = score * 10 + d;
    }
    const lives = inGame ? cpu.ram[0x51] : 0;
    const stage = inGame ? Math.max(1, cpu.ram[0x85]) : 1;
    return { score, lives, stage };
  }
}
