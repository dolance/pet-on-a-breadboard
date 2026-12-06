# Pet on a Breadboard

Crumb is a pocket pet with an assembly program for a brain. Press **Feed** and
Crumb wakes up furious. On the wiring bench, move Feed from **Alarm** to
**Eat** and try again. The same button now sends a different signal to the VM.

## Run locally

Requires Node.js 22 or newer. Run `npm start` and open
[http://127.0.0.1:4174/](http://127.0.0.1:4174/). Run `npm test` to check
the assembler, event VM, and starter programs. In PowerShell, use `npm.cmd`
if scripts are disabled. The app has no package dependencies.

## Present it

1. Click **Feed** with its original route. Crumb gets angry and hunger stays
   at `11` (3). Open **Inspect the brain** to see `Feed → ALARM` in the trace.
2. Change **Feed connects to** to **Eat** and click Feed again. Crumb calms
   down and its hunger drops from `11` to `10`. Locate the write to address `00`.
3. Leave the wire on Eat. In **Brain**, replace the block from `eat:` through
   `STORE HUNGER` with the following block. Keep `calm:` and everything below it.
   Click **Assemble**, then Feed. The trace shows hunger falling from `11` to `01`.

```asm
eat:    LOAD HUNGER
        JNZ check_one
        JMP calm
check_one: XORI 1
        JNZ subtract_two
        LDI 0
        JMP save_meal
subtract_two: LOAD HUNGER
        ADDI 254
save_meal: STORE HUNGER
```

Use **Load starter** to restore the starter assembly. **Reset pet and wires**
returns Crumb and the two wires to their starting conditions using the active
program. Each successful assembly resets Crumb and keeps your wiring.

## Machine reference

One instruction per line. Labels and mnemonics are case-insensitive, labels
end in `:`, and `#` starts a comment. Literals accept decimal or `0x` hexadecimal.
Instructions are two bytes. PC and branch addresses are byte offsets. The
assembler reports source lines and supports up to 64 instructions. RAM is 16 bytes.

| Opcode | Source form | Effect |
| --- | --- | --- |
| `01` | `LDI byte` | Write the byte to A |
| `02` | `ADDI byte` | Add to A modulo 256 |
| `03` | `LOAD addr` | Read RAM into A |
| `04` | `STORE addr` | Write A to RAM |
| `05` | `SENSE port` | Set A to 1 if the named port matches the event, or 0 otherwise |
| `06` | `JNZ label` | Jump when A is nonzero |
| `07` | `JMP label` | Jump unconditionally |
| `08` | `HALT` | Commit valid RAM and end the event. Encoded operand is `00`. |
| `09` | `XORI byte` | XOR the operand with A |

RAM aliases are `HUNGER` (`00`) and `MOOD` (`01`). Hunger is 0–3. Mood is
0 for calm, 1 for angry, and 2 for asleep. The named input codes are `EAT`
(`00`), `NAP` (`01`), `ALARM` (`02`), and `TICK` (`03`).

Each input starts at PC 0 and A 0 with a copy of the previous RAM. The VM
fetches and decodes the actual emitted bytes. A valid `HALT` commits writes.
A crash, out-of-range pet state, or execution beyond 64 instructions rolls
back the event. The trace retains attempted writes and reports the rollback.

## Development and acknowledgments

I developed the pet concept and the rewirable Feed interaction through
discussion and feedback. **OpenAI Codex provided substantial AI assistance
with the assembler, VM, browser interface, tests, and submission materials.**
The assembler and debugger patterns build on my earlier CS 240 project,
[Boss Fight in 16 Instructions](https://github.com/dolance/boss-fight-in-16-instructions).
CircuitVerse inspired the wiring interaction. The wiring bench is a browser
interface for choosing VM input signals.
