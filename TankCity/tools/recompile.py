import base64
import os
import struct
import sys

from disasm import OPCODES, BRANCH_OPS

def emit_addr_expr(mode, arg):
    if mode == "ZP0":
        return f"0x{arg:02X}"
    elif mode == "ZPX":
        return f"((0x{arg:02X} + c.x) & 0xFF)"
    elif mode == "ZPY":
        return f"((0x{arg:02X} + c.y) & 0xFF)"
    elif mode == "ABS":
        return f"0x{arg:04X}"
    elif mode == "ABX":
        return f"((0x{arg:04X} + c.x) & 0xFFFF)"
    elif mode == "ABY":
        return f"((0x{arg:04X} + c.y) & 0xFFFF)"
    elif mode == "IZX":
        return f"c.read16ZP((0x{arg:02X} + c.x) & 0xFF)"
    elif mode == "IZY":
        return f"((c.read16ZP(0x{arg:02X}) + c.y) & 0xFFFF)"
    return "0"

def emit_read(mode, arg):
    if mode == "IMM":
        return f"0x{arg:02X}"
    return f"c.read({emit_addr_expr(mode, arg)})"

def read_bank_byte(prg, bank, fixed_bank, addr):
    if addr >= 0xC000:
        return prg[(fixed_bank << 14) | (addr & 0x3FFF)]
    return prg[(bank << 14) | (addr & 0x3FFF)]

def compile_instruction(pc, op, prg, bank, fixed_bank):
    mnem, mode, size, cycles = OPCODES[op]
    b1 = read_bank_byte(prg, bank, fixed_bank, (pc + 1) & 0xFFFF)
    b2 = read_bank_byte(prg, bank, fixed_bank, (pc + 2) & 0xFFFF)
    arg = b1 if size == 2 else (b1 | (b2 << 8)) if size == 3 else 0

    lines = []
    if mnem == "LDA":
        lines.append(f"c.a = c.setZN({emit_read(mode, arg)});")
    elif mnem == "LDX":
        lines.append(f"c.x = c.setZN({emit_read(mode, arg)});")
    elif mnem == "LDY":
        lines.append(f"c.y = c.setZN({emit_read(mode, arg)});")
    elif mnem == "STA":
        lines.append(f"c.write({emit_addr_expr(mode, arg)}, c.a);")
    elif mnem == "STX":
        lines.append(f"c.write({emit_addr_expr(mode, arg)}, c.x);")
    elif mnem == "STY":
        lines.append(f"c.write({emit_addr_expr(mode, arg)}, c.y);")
    elif mnem == "TAX":
        lines.append("c.x = c.setZN(c.a);")
    elif mnem == "TAY":
        lines.append("c.y = c.setZN(c.a);")
    elif mnem == "TXA":
        lines.append("c.a = c.setZN(c.x);")
    elif mnem == "TYA":
        lines.append("c.a = c.setZN(c.y);")
    elif mnem == "TSX":
        lines.append("c.x = c.setZN(c.sp);")
    elif mnem == "TXS":
        lines.append("c.sp = c.x;")
    elif mnem == "PHA":
        lines.append("c.push(c.a);")
    elif mnem == "PLA":
        lines.append("c.a = c.setZN(c.pop());")
    elif mnem == "PHP":
        lines.append("c.push(c.p | 0x30);")
    elif mnem == "PLP":
        lines.append("c.p = (c.pop() & 0xEF) | 0x20;")
    elif mnem == "AND":
        lines.append(f"c.a = c.setZN(c.a & {emit_read(mode, arg)});")
    elif mnem == "ORA":
        lines.append(f"c.a = c.setZN(c.a | {emit_read(mode, arg)});")
    elif mnem == "EOR":
        lines.append(f"c.a = c.setZN(c.a ^ {emit_read(mode, arg)});")
    elif mnem == "BIT":
        lines.append(f"c.bit({emit_read(mode, arg)});")
    elif mnem == "ADC":
        lines.append(f"c.adc({emit_read(mode, arg)});")
    elif mnem == "SBC":
        lines.append(f"c.sbc({emit_read(mode, arg)});")
    elif mnem == "CMP":
        lines.append(f"c.cmp(c.a, {emit_read(mode, arg)});")
    elif mnem == "CPX":
        lines.append(f"c.cmp(c.x, {emit_read(mode, arg)});")
    elif mnem == "CPY":
        lines.append(f"c.cmp(c.y, {emit_read(mode, arg)});")
    elif mnem == "INX":
        lines.append("c.x = c.setZN((c.x + 1) & 0xFF);")
    elif mnem == "INY":
        lines.append("c.y = c.setZN((c.y + 1) & 0xFF);")
    elif mnem == "DEX":
        lines.append("c.x = c.setZN((c.x - 1) & 0xFF);")
    elif mnem == "DEY":
        lines.append("c.y = c.setZN((c.y - 1) & 0xFF);")
    elif mnem == "INC":
        addr_e = emit_addr_expr(mode, arg)
        lines.append(f"{{ const a = {addr_e}; c.write(a, c.setZN((c.read(a) + 1) & 0xFF)); }}")
    elif mnem == "DEC":
        addr_e = emit_addr_expr(mode, arg)
        lines.append(f"{{ const a = {addr_e}; c.write(a, c.setZN((c.read(a) - 1) & 0xFF)); }}")
    elif mnem == "ASL":
        if mode == "ACC":
            lines.append("c.p = (c.p & ~1) | ((c.a >> 7) & 1); c.a = c.setZN((c.a << 1) & 0xFF);")
        else:
            addr_e = emit_addr_expr(mode, arg)
            lines.append(f"{{ const a = {addr_e}; const v = c.read(a); c.p = (c.p & ~1) | ((v >> 7) & 1); c.write(a, c.setZN((v << 1) & 0xFF)); }}")
    elif mnem == "LSR":
        if mode == "ACC":
            lines.append("c.p = (c.p & ~1) | (c.a & 1); c.a = c.setZN(c.a >> 1);")
        else:
            addr_e = emit_addr_expr(mode, arg)
            lines.append(f"{{ const a = {addr_e}; const v = c.read(a); c.p = (c.p & ~1) | (v & 1); c.write(a, c.setZN(v >> 1)); }}")
    elif mnem == "ROL":
        if mode == "ACC":
            lines.append("{ const k = c.p & 1; c.p = (c.p & ~1) | ((c.a >> 7) & 1); c.a = c.setZN(((c.a << 1) | k) & 0xFF); }")
        else:
            addr_e = emit_addr_expr(mode, arg)
            lines.append(f"{{ const a = {addr_e}; const v = c.read(a); const k = c.p & 1; c.p = (c.p & ~1) | ((v >> 7) & 1); c.write(a, c.setZN(((v << 1) | k) & 0xFF)); }}")
    elif mnem == "ROR":
        if mode == "ACC":
            lines.append("{ const k = (c.p & 1) << 7; c.p = (c.p & ~1) | (c.a & 1); c.a = c.setZN((c.a >> 1) | k); }")
        else:
            addr_e = emit_addr_expr(mode, arg)
            lines.append(f"{{ const a = {addr_e}; const v = c.read(a); const k = (c.p & 1) << 7; c.p = (c.p & ~1) | (v & 1); c.write(a, c.setZN((v >> 1) | k)); }}")
    elif mnem == "CLC":
        lines.append("c.p &= ~0x01;")
    elif mnem == "SEC":
        lines.append("c.p |= 0x01;")
    elif mnem == "CLI":
        lines.append("c.p &= ~0x04;")
    elif mnem == "SEI":
        lines.append("c.p |= 0x04;")
    elif mnem == "CLV":
        lines.append("c.p &= ~0x40;")
    elif mnem == "CLD":
        lines.append("c.p &= ~0x08;")
    elif mnem == "SED":
        lines.append("c.p |= 0x08;")
    elif mnem == "NOP":
        pass
    elif mnem == "JSR":
        lines.append(f"c.push16(0x{(pc + 2) & 0xFFFF:04X}); c.pc = 0x{arg:04X}; c.tick({cycles}); return;")
        return lines, True
    elif mnem == "RTS":
        lines.append(f"c.pc = (c.pop16() + 1) & 0xFFFF; c.tick({cycles}); return;")
        return lines, True
    elif mnem == "RTI":
        lines.append(f"c.p = (c.pop() & 0xEF) | 0x20; c.pc = c.pop16(); c.tick({cycles}); return;")
        return lines, True
    elif mnem == "BRK":
        lines.append(f"c.push16(0x{(pc + 2) & 0xFFFF:04X}); c.push(c.p | 0x30); c.p |= 0x04; c.pc = c.read16(0xFFFE); c.tick({cycles}); return;")
        return lines, True
    elif mnem == "JMP":
        if mode == "ABS":
            lines.append(f"c.pc = 0x{arg:04X}; c.tick({cycles}); return;")
        else:
            hi_addr = (arg & 0xFF00) | ((arg + 1) & 0xFF)
            lines.append(f"c.pc = c.read(0x{arg:04X}) | (c.read(0x{hi_addr:04X}) << 8); c.tick({cycles}); return;")
        return lines, True
    elif mnem in BRANCH_OPS:
        offset = struct.unpack("<b", bytes([arg]))[0]
        target = (pc + size + offset) & 0xFFFF
        fallthrough = (pc + size) & 0xFFFF
        extra = 2 if (target & 0xFF00) != (fallthrough & 0xFF00) else 1
        cond = {
            "BPL": "!(c.p & 0x80)",
            "BMI": "(c.p & 0x80)",
            "BVC": "!(c.p & 0x40)",
            "BVS": "(c.p & 0x40)",
            "BCC": "!(c.p & 0x01)",
            "BCS": "(c.p & 0x01)",
            "BNE": "!(c.p & 0x02)",
            "BEQ": "(c.p & 0x02)",
        }[mnem]
        lines.append(f"if ({cond}) {{ c.pc = 0x{target:04X}; c.tick({cycles + extra}); }} else {{ c.pc = 0x{fallthrough:04X}; c.tick({cycles}); }} return;")
        return lines, True

    lines.append(f"c.tick({cycles});")
    return lines, False

def trace_region(prg, bank, fixed_bank, seeds, min_pc, max_pc):
    entries = set(s for s in seeds if min_pc <= s <= max_pc)
    visited = set()
    queue = list(entries)
    cross_seeds = set()

    while queue:
        pc = queue.pop()
        if pc in visited or pc < min_pc or pc > max_pc:
            continue
        while min_pc <= pc <= max_pc and pc not in visited:
            op = read_bank_byte(prg, bank, fixed_bank, pc)
            if op not in OPCODES:
                break
            mnem, mode, size, _ = OPCODES[op]
            visited.add(pc)
            b1 = read_bank_byte(prg, bank, fixed_bank, (pc + 1) & 0xFFFF)
            b2 = read_bank_byte(prg, bank, fixed_bank, (pc + 2) & 0xFFFF)
            if mnem in ("RTS", "RTI", "BRK"):
                break
            elif mnem == "JMP":
                if mode == "ABS":
                    target = b1 | (b2 << 8)
                    if min_pc <= target <= max_pc:
                        entries.add(target)
                        queue.append(target)
                    elif 0x8000 <= target <= 0xFFFF:
                        cross_seeds.add(target)
                break
            elif mnem == "JSR":
                target = b1 | (b2 << 8)
                ret_pc = (pc + size) & 0xFFFF
                if min_pc <= target <= max_pc:
                    entries.add(target)
                    queue.append(target)
                elif 0x8000 <= target <= 0xFFFF:
                    cross_seeds.add(target)
                if min_pc <= ret_pc <= max_pc:
                    entries.add(ret_pc)
                    queue.append(ret_pc)
                break
            elif mnem in BRANCH_OPS:
                offset = struct.unpack("<b", bytes([b1]))[0]
                target = (pc + size + offset) & 0xFFFF
                fall = (pc + size) & 0xFFFF
                if min_pc <= target <= max_pc:
                    entries.add(target)
                    queue.append(target)
                if min_pc <= fall <= max_pc:
                    entries.add(fall)
                    queue.append(fall)
                break
            else:
                pc = (pc + size) & 0xFFFF

    return entries, cross_seeds

def recompile(rom_path, out_dir):
    with open(rom_path, "rb") as f:
        data = f.read()
    num_banks = data[4]
    chr_banks = data[5]
    prg_size = num_banks * 16384
    chr_size = chr_banks * 8192
    prg = data[16:16 + prg_size]
    chr_rom = data[16 + prg_size:16 + prg_size + chr_size] if chr_size > 0 else b""
    fixed_bank = num_banks - 1

    # Write src/rom_data.js
    prg_b64 = base64.b64encode(prg).decode("ascii")
    chr_b64 = base64.b64encode(chr_rom).decode("ascii")
    with open(os.path.join(out_dir, "src", "rom_data.js"), "w", encoding="utf-8") as f:
        f.write(f"// Embedded PRG-ROM ({prg_size // 1024}KB) and CHR-ROM ({chr_size // 1024}KB)\n")
        f.write("function b64ToBytes(b64) {\n")
        f.write("  const bin = atob(b64);\n")
        f.write("  const out = new Uint8Array(bin.length);\n")
        f.write("  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);\n")
        f.write("  return out;\n}\n")
        f.write(f'export const PRG_ROM = b64ToBytes("{prg_b64}");\n')
        f.write(f'export const CHR_ROM = b64ToBytes("{chr_b64}");\n')

    fixed_slice = prg[fixed_bank * 16384:(fixed_bank + 1) * 16384]
    nmi, reset, irq = struct.unpack("<HHH", fixed_slice[-6:])

    fixed_entries, bank_seeds = trace_region(prg, fixed_bank, fixed_bank, {reset, nmi, irq}, 0xC000, 0xFFFF)
    sorted_fixed = sorted(e for e in fixed_entries if read_bank_byte(prg, fixed_bank, fixed_bank, e) in OPCODES)

    bank_entries_list = []
    for b in range(num_banks):
        b_entries, _ = trace_region(prg, b, fixed_bank, bank_seeds, 0x8000, 0xBFFF)
        sorted_b = sorted(e for e in b_entries if read_bank_byte(prg, b, fixed_bank, e) in OPCODES)
        bank_entries_list.append(sorted_b)

    out_path = os.path.join(out_dir, "src", "cpu", "recompiled.js")
    total_blocks = len(sorted_fixed) + sum(len(x) for x in bank_entries_list)

    with open(out_path, "w", encoding="utf-8") as f:
        f.write("// Statically Recompiled 6502 Basic Blocks for Contrattack (UxROM / Mapper 2)\n")
        f.write(f"// {total_blocks} basic blocks lifted from {prg_size // 1024}KB PRG-ROM\n\n")

        for entry in sorted_fixed:
            f.write(f"function f_{entry:04X}(c) {{\n")
            pc = entry
            while 0xC000 <= pc <= 0xFFFF:
                op = read_bank_byte(prg, fixed_bank, fixed_bank, pc)
                if op not in OPCODES:
                    f.write(f"  c.pc = 0x{pc:04X}; return;\n")
                    break
                _, _, size, _ = OPCODES[op]
                lines, is_term = compile_instruction(pc, op, prg, fixed_bank, fixed_bank)
                for line in lines:
                    f.write(f"  {line}\n")
                if is_term:
                    break
                pc = (pc + size) & 0xFFFF
                if pc in fixed_entries or pc < 0xC000:
                    f.write(f"  c.pc = 0x{pc:04X}; return;\n")
                    break
            f.write("}\n")

        for b in range(num_banks):
            entries_set = set(bank_entries_list[b])
            for entry in bank_entries_list[b]:
                f.write(f"function b{b}_{entry:04X}(c) {{\n")
                pc = entry
                while 0x8000 <= pc <= 0xBFFF:
                    op = read_bank_byte(prg, b, fixed_bank, pc)
                    if op not in OPCODES:
                        f.write(f"  c.pc = 0x{pc:04X}; return;\n")
                        break
                    _, _, size, _ = OPCODES[op]
                    lines, is_term = compile_instruction(pc, op, prg, b, fixed_bank)
                    for line in lines:
                        f.write(f"  {line}\n")
                    if is_term:
                        break
                    pc = (pc + size) & 0xFFFF
                    if pc in entries_set or pc >= 0xC000:
                        f.write(f"  c.pc = 0x{pc:04X}; return;\n")
                        break
                f.write("}\n")

        f.write("\nexport function registerSubroutines(cpu) {\n")
        for entry in sorted_fixed:
            f.write(f"  cpu.fixedBlocks[0x{entry - 0xC000:04X}] = f_{entry:04X};\n")
        for b in range(num_banks):
            for entry in bank_entries_list[b]:
                f.write(f"  cpu.bankBlocks[{b}][0x{entry - 0x8000:04X}] = b{b}_{entry:04X};\n")
        f.write("}\n")

    print(f"Recompiled {total_blocks} basic blocks ({len(sorted_fixed)} fixed + {total_blocks - len(sorted_fixed)} banked) to {out_path}")

if __name__ == "__main__":
    rom = sys.argv[1] if len(sys.argv) > 1 else r".\BattleCity (Japan)\BattleCity (Japan).nes"
    out = sys.argv[2] if len(sys.argv) > 2 else r".\TankCity"
    recompile(rom, out)
