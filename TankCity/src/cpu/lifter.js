// In-Browser 6502 Basic-Block Lifter for Contrattack (UxROM / Mapper 2)
// Supports 128KB+ PRG-ROM (switchable $8000-$BFFF banks + fixed $C000-$FFFF bank)
// and on-demand basic-block lifting for indirect jumps & RTS jump tables.

const OPCODES = {
  0x00: ["BRK", "IMP", 1, 7], 0x01: ["ORA", "IZX", 2, 6], 0x05: ["ORA", "ZP0", 2, 3], 0x06: ["ASL", "ZP0", 2, 5],
  0x08: ["PHP", "IMP", 1, 3], 0x09: ["ORA", "IMM", 2, 2], 0x0A: ["ASL", "ACC", 1, 2], 0x0D: ["ORA", "ABS", 3, 4],
  0x0E: ["ASL", "ABS", 3, 6], 0x10: ["BPL", "REL", 2, 2], 0x11: ["ORA", "IZY", 2, 5], 0x15: ["ORA", "ZPX", 2, 4],
  0x16: ["ASL", "ZPX", 2, 6], 0x18: ["CLC", "IMP", 1, 2], 0x19: ["ORA", "ABY", 3, 4], 0x1D: ["ORA", "ABX", 3, 4],
  0x1E: ["ASL", "ABX", 3, 7], 0x20: ["JSR", "ABS", 3, 6], 0x21: ["AND", "IZX", 2, 6], 0x24: ["BIT", "ZP0", 2, 3],
  0x25: ["AND", "ZP0", 2, 3], 0x26: ["ROL", "ZP0", 2, 5], 0x28: ["PLP", "IMP", 1, 4], 0x29: ["AND", "IMM", 2, 2],
  0x2A: ["ROL", "ACC", 1, 2], 0x2C: ["BIT", "ABS", 3, 4], 0x2D: ["AND", "ABS", 3, 4], 0x2E: ["ROL", "ABS", 3, 6],
  0x30: ["BMI", "REL", 2, 2], 0x31: ["AND", "IZY", 2, 5], 0x35: ["AND", "ZPX", 2, 4], 0x36: ["ROL", "ZPX", 2, 6],
  0x38: ["SEC", "IMP", 1, 2], 0x39: ["AND", "ABY", 3, 4], 0x3D: ["AND", "ABX", 3, 4], 0x3E: ["ROL", "ABX", 3, 7],
  0x40: ["RTI", "IMP", 1, 6], 0x41: ["EOR", "IZX", 2, 6], 0x45: ["EOR", "ZP0", 2, 3], 0x46: ["LSR", "ZP0", 2, 5],
  0x48: ["PHA", "IMP", 1, 3], 0x49: ["EOR", "IMM", 2, 2], 0x4A: ["LSR", "ACC", 1, 2], 0x4C: ["JMP", "ABS", 3, 3],
  0x4D: ["EOR", "ABS", 3, 4], 0x4E: ["LSR", "ABS", 3, 6], 0x50: ["BVC", "REL", 2, 2], 0x51: ["EOR", "IZY", 2, 5],
  0x55: ["EOR", "ZPX", 2, 4], 0x56: ["LSR", "ZPX", 2, 6], 0x58: ["CLI", "IMP", 1, 2], 0x59: ["EOR", "ABY", 3, 4],
  0x5D: ["EOR", "ABX", 3, 4], 0x5E: ["LSR", "ABX", 3, 7], 0x60: ["RTS", "IMP", 1, 6], 0x61: ["ADC", "IZX", 2, 6],
  0x65: ["ADC", "ZP0", 2, 3], 0x66: ["ROR", "ZP0", 2, 5], 0x68: ["PLA", "IMP", 1, 4], 0x69: ["ADC", "IMM", 2, 2],
  0x6A: ["ROR", "ACC", 1, 2], 0x6C: ["JMP", "IND", 3, 5], 0x6D: ["ADC", "ABS", 3, 4], 0x6E: ["ROR", "ABS", 3, 6],
  0x70: ["BVS", "REL", 2, 2], 0x71: ["ADC", "IZY", 2, 5], 0x75: ["ADC", "ZPX", 2, 4], 0x76: ["ROR", "ZPX", 2, 6],
  0x78: ["SEI", "IMP", 1, 2], 0x79: ["ADC", "ABY", 3, 4], 0x7D: ["ADC", "ABX", 3, 4], 0x7E: ["ROR", "ABX", 3, 7],
  0x81: ["STA", "IZX", 2, 6], 0x84: ["STY", "ZP0", 2, 3], 0x85: ["STA", "ZP0", 2, 3], 0x86: ["STX", "ZP0", 2, 3],
  0x88: ["DEY", "IMP", 1, 2], 0x8A: ["TXA", "IMP", 1, 2], 0x8C: ["STY", "ABS", 3, 4], 0x8D: ["STA", "ABS", 3, 4],
  0x8E: ["STX", "ABS", 3, 4], 0x90: ["BCC", "REL", 2, 2], 0x91: ["STA", "IZY", 2, 6], 0x94: ["STY", "ZPX", 2, 4],
  0x95: ["STA", "ZPX", 2, 4], 0x96: ["STX", "ZPY", 2, 4], 0x98: ["TYA", "IMP", 1, 2], 0x99: ["STA", "ABY", 3, 5],
  0x9A: ["TXS", "IMP", 1, 2], 0x9D: ["STA", "ABX", 3, 5], 0xA0: ["LDY", "IMM", 2, 2], 0xA1: ["LDA", "IZX", 2, 6],
  0xA2: ["LDX", "IMM", 2, 2], 0xA4: ["LDY", "ZP0", 2, 3], 0xA5: ["LDA", "ZP0", 2, 3], 0xA6: ["LDX", "ZP0", 2, 3],
  0xA8: ["TAY", "IMP", 1, 2], 0xA9: ["LDA", "IMM", 2, 2], 0xAA: ["TAX", "IMP", 1, 2], 0xAC: ["LDY", "ABS", 3, 4],
  0xAD: ["LDA", "ABS", 3, 4], 0xAE: ["LDX", "ABS", 3, 4], 0xB0: ["BCS", "REL", 2, 2], 0xB1: ["LDA", "IZY", 2, 5],
  0xB4: ["LDY", "ZPX", 2, 4], 0xB5: ["LDA", "ZPX", 2, 4], 0xB6: ["LDX", "ZPY", 2, 4], 0xB8: ["CLV", "IMP", 1, 2],
  0xB9: ["LDA", "ABY", 3, 4], 0xBA: ["TSX", "IMP", 1, 2], 0xBC: ["LDY", "ABX", 3, 4], 0xBD: ["LDA", "ABX", 3, 4],
  0xBE: ["LDX", "ABY", 3, 4], 0xC0: ["CPY", "IMM", 2, 2], 0xC1: ["CMP", "IZX", 2, 6], 0xC4: ["CPY", "ZP0", 2, 3],
  0xC5: ["CMP", "ZP0", 2, 3], 0xC6: ["DEC", "ZP0", 2, 5], 0xC8: ["INY", "IMP", 1, 2], 0xC9: ["CMP", "IMM", 2, 2],
  0xCA: ["DEX", "IMP", 1, 2], 0xCC: ["CPY", "ABS", 3, 4], 0xCD: ["CMP", "ABS", 3, 4], 0xCE: ["DEC", "ABS", 3, 6],
  0xD0: ["BNE", "REL", 2, 2], 0xD1: ["CMP", "IZY", 2, 5], 0xD5: ["CMP", "ZPX", 2, 4], 0xD6: ["DEC", "ZPX", 2, 6],
  0xD8: ["CLD", "IMP", 1, 2], 0xD9: ["CMP", "ABY", 3, 4], 0xDD: ["CMP", "ABX", 3, 4], 0xDE: ["DEC", "ABX", 3, 7],
  0xE0: ["CPX", "IMM", 2, 2], 0xE1: ["SBC", "IZX", 2, 6], 0xE4: ["CPX", "ZP0", 2, 3], 0xE5: ["SBC", "ZP0", 2, 3],
  0xE6: ["INC", "ZP0", 2, 5], 0xE8: ["INX", "IMP", 1, 2], 0xE9: ["SBC", "IMM", 2, 2], 0xEA: ["NOP", "IMP", 1, 2],
  0xEC: ["CPX", "ABS", 3, 4], 0xED: ["SBC", "ABS", 3, 4], 0xEE: ["INC", "ABS", 3, 6], 0xF0: ["BEQ", "REL", 2, 2],
  0xF1: ["SBC", "IZY", 2, 5], 0xF5: ["SBC", "ZPX", 2, 4], 0xF6: ["INC", "ZPX", 2, 6], 0xF8: ["SED", "IMP", 1, 2],
  0xF9: ["SBC", "ABY", 3, 4], 0xFD: ["SBC", "ABX", 3, 4], 0xFE: ["INC", "ABX", 3, 7],
};

const BRANCH_CONDS = {
  BPL: "!(c.p & 0x80)", BMI: "(c.p & 0x80)",
  BVC: "!(c.p & 0x40)", BVS: "(c.p & 0x40)",
  BCC: "!(c.p & 0x01)", BCS: "(c.p & 0x01)",
  BNE: "!(c.p & 0x02)", BEQ: "(c.p & 0x02)",
};

function addrExpr(mode, arg) {
  switch (mode) {
    case "ZP0": return `${arg}`;
    case "ZPX": return `((${arg} + c.x) & 0xFF)`;
    case "ZPY": return `((${arg} + c.y) & 0xFF)`;
    case "ABS": return `${arg}`;
    case "ABX": return `((${arg} + c.x) & 0xFFFF)`;
    case "ABY": return `((${arg} + c.y) & 0xFFFF)`;
    case "IZX": return `c.read16ZP((${arg} + c.x) & 0xFF)`;
    case "IZY": return `((c.read16ZP(${arg}) + c.y) & 0xFFFF)`;
    default: return "0";
  }
}

function readExpr(mode, arg) {
  return mode === "IMM" ? `${arg}` : `c.read(${addrExpr(mode, arg)})`;
}

function readRomByte(prg, bank, fixedBank, addr) {
  if (addr >= 0xC000) return prg[(fixedBank << 14) | (addr & 0x3FFF)];
  return prg[(bank << 14) | (addr & 0x3FFF)];
}

function compileBlock(prg, bank, fixedBank, entry, entriesSet) {
  let body = "";
  let pc = entry;
  const isFixed = entry >= 0xC000;
  const minPc = isFixed ? 0xC000 : 0x8000;
  const maxPc = isFixed ? 0xFFFF : 0xBFFF;

  while (pc >= minPc && pc <= maxPc) {
    const op = readRomByte(prg, bank, fixedBank, pc);
    const info = OPCODES[op];
    if (!info) {
      if (body.length === 0) return null;
      body += `c.pc=${pc};return;`;
      break;
    }
    const [mnem, mode, size, cyc] = info;
    const b1 = readRomByte(prg, bank, fixedBank, (pc + 1) & 0xFFFF);
    const b2 = readRomByte(prg, bank, fixedBank, (pc + 2) & 0xFFFF);
    const arg = size === 2 ? b1 : size === 3 ? (b1 | (b2 << 8)) : 0;

    if (mnem === "LDA") body += `c.a=c.setZN(${readExpr(mode, arg)});`;
    else if (mnem === "LDX") body += `c.x=c.setZN(${readExpr(mode, arg)});`;
    else if (mnem === "LDY") body += `c.y=c.setZN(${readExpr(mode, arg)});`;
    else if (mnem === "STA") body += `c.write(${addrExpr(mode, arg)},c.a);`;
    else if (mnem === "STX") body += `c.write(${addrExpr(mode, arg)},c.x);`;
    else if (mnem === "STY") body += `c.write(${addrExpr(mode, arg)},c.y);`;
    else if (mnem === "TAX") body += `c.x=c.setZN(c.a);`;
    else if (mnem === "TAY") body += `c.y=c.setZN(c.a);`;
    else if (mnem === "TXA") body += `c.a=c.setZN(c.x);`;
    else if (mnem === "TYA") body += `c.a=c.setZN(c.y);`;
    else if (mnem === "TSX") body += `c.x=c.setZN(c.sp);`;
    else if (mnem === "TXS") body += `c.sp=c.x;`;
    else if (mnem === "PHA") body += `c.push(c.a);`;
    else if (mnem === "PLA") body += `c.a=c.setZN(c.pop());`;
    else if (mnem === "PHP") body += `c.push(c.p|0x30);`;
    else if (mnem === "PLP") body += `c.p=(c.pop()&0xEF)|0x20;`;
    else if (mnem === "AND") body += `c.a=c.setZN(c.a&${readExpr(mode, arg)});`;
    else if (mnem === "ORA") body += `c.a=c.setZN(c.a|${readExpr(mode, arg)});`;
    else if (mnem === "EOR") body += `c.a=c.setZN(c.a^${readExpr(mode, arg)});`;
    else if (mnem === "BIT") body += `c.bit(${readExpr(mode, arg)});`;
    else if (mnem === "ADC") body += `c.adc(${readExpr(mode, arg)});`;
    else if (mnem === "SBC") body += `c.sbc(${readExpr(mode, arg)});`;
    else if (mnem === "CMP") body += `c.cmp(c.a,${readExpr(mode, arg)});`;
    else if (mnem === "CPX") body += `c.cmp(c.x,${readExpr(mode, arg)});`;
    else if (mnem === "CPY") body += `c.cmp(c.y,${readExpr(mode, arg)});`;
    else if (mnem === "INX") body += `c.x=c.setZN((c.x+1)&0xFF);`;
    else if (mnem === "INY") body += `c.y=c.setZN((c.y+1)&0xFF);`;
    else if (mnem === "DEX") body += `c.x=c.setZN((c.x-1)&0xFF);`;
    else if (mnem === "DEY") body += `c.y=c.setZN((c.y-1)&0xFF);`;
    else if (mnem === "INC") body += `{const a=${addrExpr(mode, arg)};c.write(a,c.setZN((c.read(a)+1)&0xFF));}`;
    else if (mnem === "DEC") body += `{const a=${addrExpr(mode, arg)};c.write(a,c.setZN((c.read(a)-1)&0xFF));}`;
    else if (mnem === "ASL") body += mode === "ACC" ? `c.p=(c.p&~1)|((c.a>>7)&1);c.a=c.setZN((c.a<<1)&0xFF);` : `{const a=${addrExpr(mode, arg)};const v=c.read(a);c.p=(c.p&~1)|((v>>7)&1);c.write(a,c.setZN((v<<1)&0xFF));}`;
    else if (mnem === "LSR") body += mode === "ACC" ? `c.p=(c.p&~1)|(c.a&1);c.a=c.setZN(c.a>>1);` : `{const a=${addrExpr(mode, arg)};const v=c.read(a);c.p=(c.p&~1)|(v&1);c.write(a,c.setZN(v>>1));}`;
    else if (mnem === "ROL") body += mode === "ACC" ? `{const k=c.p&1;c.p=(c.p&~1)|((c.a>>7)&1);c.a=c.setZN(((c.a<<1)|k)&0xFF);}` : `{const a=${addrExpr(mode, arg)};const v=c.read(a);const k=c.p&1;c.p=(c.p&~1)|((v>>7)&1);c.write(a,c.setZN(((v<<1)|k)&0xFF));}`;
    else if (mnem === "ROR") body += mode === "ACC" ? `{const k=(c.p&1)<<7;c.p=(c.p&~1)|(c.a&1);c.a=c.setZN((c.a>>1)|k);}` : `{const a=${addrExpr(mode, arg)};const v=c.read(a);const k=(c.p&1)<<7;c.p=(c.p&~1)|(v&1);c.write(a,c.setZN((v>>1)|k));}`;
    else if (mnem === "CLC") body += `c.p&=~1;`;
    else if (mnem === "SEC") body += `c.p|=1;`;
    else if (mnem === "CLI") body += `c.p&=~4;`;
    else if (mnem === "SEI") body += `c.p|=4;`;
    else if (mnem === "CLV") body += `c.p&=~0x40;`;
    else if (mnem === "CLD") body += `c.p&=~8;`;
    else if (mnem === "SED") body += `c.p|=8;`;
    else if (mnem === "JSR") { body += `c.push16(${(pc + 2) & 0xFFFF});c.pc=${arg};c.tick(${cyc});return;`; break; }
    else if (mnem === "RTS") { body += `c.pc=(c.pop16()+1)&0xFFFF;c.tick(${cyc});return;`; break; }
    else if (mnem === "RTI") { body += `c.p=(c.pop()&0xEF)|0x20;c.pc=c.pop16();c.tick(${cyc});return;`; break; }
    else if (mnem === "BRK") { body += `c.push16(${(pc + 2) & 0xFFFF});c.push(c.p|0x30);c.p|=4;c.pc=c.read16(0xFFFE);c.tick(${cyc});return;`; break; }
    else if (mnem === "JMP") {
      if (mode === "ABS") body += `c.pc=${arg};c.tick(${cyc});return;`;
      else { const hi = (arg & 0xFF00) | ((arg + 1) & 0xFF); body += `c.pc=c.read(${arg})|(c.read(${hi})<<8);c.tick(${cyc});return;`; }
      break;
    } else if (BRANCH_CONDS[mnem]) {
      const off = (arg << 24) >> 24;
      const t = (pc + size + off) & 0xFFFF;
      const f = (pc + size) & 0xFFFF;
      const ex = (t & 0xFF00) !== (f & 0xFF00) ? 2 : 1;
      body += `if(${BRANCH_CONDS[mnem]}){c.pc=${t};c.tick(${cyc + ex});}else{c.pc=${f};c.tick(${cyc});}return;`;
      break;
    }

    body += `c.tick(${cyc});`;
    pc = (pc + size) & 0xFFFF;
    if (entriesSet && entriesSet.has(pc)) { body += `c.pc=${pc};return;`; break; }
    if (pc > maxPc) { body += `c.pc=${pc};return;`; break; }
  }
  return new Function("c", body);
}

export function liftBlockAt(prg, cpu, pc, bank) {
  if (pc < 0x8000 || pc > 0xFFFF) return null;
  const fixedBank = cpu.fixedBank;
  const fn = compileBlock(prg, bank, fixedBank, pc, null);
  if (!fn) return null;
  if (pc >= 0xC000) cpu.fixedBlocks[pc - 0xC000] = fn;
  else cpu.bankBlocks[bank][pc - 0x8000] = fn;
  return fn;
}

export function liftRom(prg, cpu) {
  const numBanks = cpu.numBanks;
  const fixedBank = cpu.fixedBank;
  const nmi = readRomByte(prg, fixedBank, fixedBank, 0xFFFA) | (readRomByte(prg, fixedBank, fixedBank, 0xFFFB) << 8);
  const reset = readRomByte(prg, fixedBank, fixedBank, 0xFFFC) | (readRomByte(prg, fixedBank, fixedBank, 0xFFFD) << 8);
  const irq = readRomByte(prg, fixedBank, fixedBank, 0xFFFE) | (readRomByte(prg, fixedBank, fixedBank, 0xFFFF) << 8);

  const fixedEntries = new Set([reset, nmi, irq]);
  const bankSeeds = new Set();
  const visitedFixed = new Set();
  const queue = [reset, nmi, irq];

  // 1. Discover static control flow in fixed bank ($C000-$FFFF)
  while (queue.length) {
    let pc = queue.pop();
    if (pc < 0xC000) {
      if (pc >= 0x8000) bankSeeds.add(pc);
      continue;
    }
    while (pc >= 0xC000 && pc <= 0xFFFF && !visitedFixed.has(pc)) {
      const op = readRomByte(prg, fixedBank, fixedBank, pc);
      const info = OPCODES[op];
      if (!info) break;
      const [mnem, mode, size] = info;
      visitedFixed.add(pc);
      const b1 = readRomByte(prg, fixedBank, fixedBank, (pc + 1) & 0xFFFF);
      const b2 = readRomByte(prg, fixedBank, fixedBank, (pc + 2) & 0xFFFF);
      if (mnem === "RTS" || mnem === "RTI" || mnem === "BRK") break;
      if (mnem === "JMP") {
        if (mode === "ABS") {
          const t = b1 | (b2 << 8);
          if (t >= 0xC000) fixedEntries.add(t);
          else if (t >= 0x8000) bankSeeds.add(t);
          queue.push(t);
        }
        break;
      }
      if (mnem === "JSR") {
        const t = b1 | (b2 << 8);
        const r = (pc + size) & 0xFFFF;
        if (t >= 0xC000) fixedEntries.add(t);
        else if (t >= 0x8000) bankSeeds.add(t);
        fixedEntries.add(r);
        queue.push(t);
        queue.push(r);
        break;
      }
      if (BRANCH_CONDS[mnem]) {
        const off = (b1 << 24) >> 24;
        const t = (pc + size + off) & 0xFFFF;
        const f = (pc + size) & 0xFFFF;
        if (t >= 0xC000) fixedEntries.add(t);
        fixedEntries.add(f);
        queue.push(t);
        queue.push(f);
        break;
      }
      pc = (pc + size) & 0xFFFF;
    }
  }

  for (const entry of fixedEntries) {
    if (entry >= 0xC000 && entry <= 0xFFFF && OPCODES[readRomByte(prg, fixedBank, fixedBank, entry)]) {
      cpu.fixedBlocks[entry - 0xC000] = compileBlock(prg, fixedBank, fixedBank, entry, fixedEntries);
    }
  }

  // 2. Discover & lift static entry points in each switchable bank ($8000-$BFFF)
  for (let bank = 0; bank < numBanks; bank++) {
    const entries = new Set(bankSeeds);
    const visited = new Set();
    const bq = [...bankSeeds];
    while (bq.length) {
      let pc = bq.pop();
      if (pc < 0x8000 || pc >= 0xC000 || visited.has(pc)) continue;
      while (pc >= 0x8000 && pc < 0xC000 && !visited.has(pc)) {
        const op = readRomByte(prg, bank, fixedBank, pc);
        const info = OPCODES[op];
        if (!info) break;
        const [mnem, mode, size] = info;
        visited.add(pc);
        const b1 = readRomByte(prg, bank, fixedBank, (pc + 1) & 0xFFFF);
        const b2 = readRomByte(prg, bank, fixedBank, (pc + 2) & 0xFFFF);
        if (mnem === "RTS" || mnem === "RTI" || mnem === "BRK") break;
        if (mnem === "JMP") {
          if (mode === "ABS") {
            const t = b1 | (b2 << 8);
            if (t >= 0x8000 && t < 0xC000) { entries.add(t); bq.push(t); }
          }
          break;
        }
        if (mnem === "JSR") {
          const t = b1 | (b2 << 8);
          const r = (pc + size) & 0xFFFF;
          if (t >= 0x8000 && t < 0xC000) { entries.add(t); bq.push(t); }
          entries.add(r);
          bq.push(r);
          break;
        }
        if (BRANCH_CONDS[mnem]) {
          const off = (b1 << 24) >> 24;
          const t = (pc + size + off) & 0xFFFF;
          const f = (pc + size) & 0xFFFF;
          if (t >= 0x8000 && t < 0xC000) { entries.add(t); bq.push(t); }
          if (f >= 0x8000 && f < 0xC000) { entries.add(f); bq.push(f); }
          break;
        }
        pc = (pc + size) & 0xFFFF;
      }
    }

    for (const entry of entries) {
      if (entry >= 0x8000 && entry < 0xC000 && OPCODES[readRomByte(prg, bank, fixedBank, entry)]) {
        cpu.bankBlocks[bank][entry - 0x8000] = compileBlock(prg, bank, fixedBank, entry, entries);
      }
    }
  }

  // 3. Attach on-demand fallback for indirect jumps and RTS jump tables
  cpu.onMissingBlock = (c, pc, bank) => liftBlockAt(c.prg, c, pc, bank);
}
