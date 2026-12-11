# TankCity — Technical Documentation

## Architecture

TankCity separates hardware emulation shims from lifted 6502 game logic:

```
TankCity/
├── index.html              # Arcade cabinet UI shell & ROM-drop overlay
├── src/
│   ├── main.js             # 60.0988 Hz NTSC loop, state save/load, UI wiring
│   ├── cpu/
│   │   ├── cpu.js          # 6502 core, 2 KB RAM, NROM-128 (Mapper 0) bus
│   │   └── lifter.js       # In-browser 6502 basic-block lifter (ROMless mode)
│   ├── ppu/
│   │   └── ppu.js          # 2C02 scanline renderer & 8 KB CHR-ROM tile atlas
│   ├── apu/
│   │   └── apu.js          # 2A03 5-channel synthesizer & 240 Hz frame counter
│   ├── input/
│   │   └── input.js        # $4016/$4017 shift register (AZERTY/QWERTY/Gamepad)
│   ├── cheats/
│   │   └── cheats.js       # Helmet Shield, Infinite Lives, Freeze Enemies, 30 Lives
│   ├── storage/
│   │   └── storage.js      # IndexedDB ROM cache & local top-10 scoreboard
│   └── rebrand/
│       └── rebrand.js      # Title-screen hook
└── tools/
    ├── disasm.py           # Recursive-descent 6502 disassembler
    ├── recompile.py        # Offline static basic-block recompiler
    ├── build.mjs           # Standalone offline HTML bundler (local)
    ├── build_pages.mjs     # ROMless GitHub Pages bundler
    └── verify_headless.mjs # Headless 900-frame verification gate
```

## CPU & Recompilation

- **Static & Lazy Lifting:** `recompile.py` (offline) and `lifter.js` (in-browser) trace from `RESET ($FFFC)`, `NMI ($FFFA)`, and `IRQ ($FFFE)`, with on-demand `liftBlockAt()` for indirect jumps and `RTS` jump tables.
- **Stack & NMI:** All `JSR`/`RTS` and `NMI`/`RTI` transitions use the real 6502 stack (`$0100-$01FF`), avoiding JS call-stack leaks.
- **Mapper 0 (NROM-128):** 16 KB PRG-ROM is mirrored across `$8000-$BFFF` and `$C000-$FFFF`; writes to `$8000-$FFFF` are ignored.

## PPU (2C02)

- Pre-decodes 8 KB CHR-ROM (`$0000-$1FFF`) into `tileAtlas` on boot.
- Implements Loopy `v`/`t`/`x`/`w` scroll latching, Horizontal mirroring, Sprite-0 hit (`$2002` bit 6), 8x8 sprites, and OAM priority (`sprDrawn`).

## APU (2A03)

- Synthesizes Pulse 1, Pulse 2, Triangle, Noise, and DMC channels with a 240 Hz frame counter (quarter-frame envelopes & linear counter, half-frame length counters & sweeps).
- Uses an inline-Blob `AudioWorkletNode` with automatic `ScriptProcessorNode` fallback, a 14 kHz low-pass filter, and a high-pass DC blocker.
