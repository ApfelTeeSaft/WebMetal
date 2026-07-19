#include "webmetal/engine.h"

#include <nlohmann/json.hpp>

namespace webmetal {

namespace {
using Operands = std::vector<std::pair<std::string, std::uint32_t>>;

const std::uint32_t* findOperand(const Operands& ops, const std::string& name) {
    for (const auto& [key, value] : ops) {
        if (key == name) return &value;
    }
    return nullptr;
}
}  // namespace

Engine::Engine() : state_(kStateFlagsBase, 0) {}

std::string Engine::version() const {
    return kEngineVersion;
}

// ---------------------------------------------------------------- loading

bool Engine::loadModel(const std::string& modelJson) {
    MachineModel model;
    std::string error;
    if (!parseMachineModel(modelJson, model, error)) {
        lastError_ = error;
        return false;
    }

    model_ = std::move(model);
    modelLoaded_ = true;
    program_.clear();
    breakpoints_.clear();
    lastError_.clear();

    // Lay the state buffer out: header, flags, banks, memories.
    std::uint32_t offset = kStateFlagsBase +
                           static_cast<std::uint32_t>(model_.flags.size());
    banks_.clear();
    for (const auto& bank : model_.banks) {
        banks_.push_back({bank.name, offset, bank.count, maskOf(bank.width),
                          bank.width});
        offset += bank.count;
    }
    memories_.clear();
    for (const auto& memory : model_.memories) {
        memories_.push_back({memory.name, offset, memory.size,
                             maskOf(memory.width), memory.width});
        offset += memory.size;
    }
    state_.assign(offset, 0);
    pcMask_ = maskOf(model_.pcWidth);

    programMemoryIndex_ = -1;
    for (std::size_t i = 0; i < memories_.size(); i++) {
        if (memories_[i].name == model_.programMemory) {
            programMemoryIndex_ = static_cast<int>(i);
        }
    }
    return true;
}

bool Engine::loadIsa(const std::string& isaJson) {
    IsaTables isa;
    std::string error;
    if (!parseIsa(isaJson, isa, error)) {
        lastError_ = error;
        return false;
    }
    isa_ = std::move(isa);
    isaLoaded_ = true;
    lastError_.clear();
    return true;
}

bool Engine::loadProgram(const std::string& segmentsJson) {
    if (!modelLoaded_) {
        lastError_ = "load a model before loading a program";
        return false;
    }
    std::vector<ProgramSegment> program;
    std::string error;
    if (!parseProgram(segmentsJson, program, error)) {
        lastError_ = error;
        return false;
    }
    if (programMemory() == nullptr) {
        lastError_ = "the model has no program memory";
        return false;
    }
    for (const auto& segment : program) {
        if (segment.address + segment.values.size() > programMemory()->size) {
            lastError_ = "program does not fit program memory";
            return false;
        }
    }
    program_ = std::move(program);
    lastError_.clear();
    reset();
    return true;
}

std::string Engine::lastError() const {
    return lastError_;
}

// -------------------------------------------------------------- execution

const Engine::MemoryInfo* Engine::programMemory() const {
    if (programMemoryIndex_ < 0 ||
        programMemoryIndex_ >= static_cast<int>(memories_.size())) {
        return nullptr;
    }
    return &memories_[programMemoryIndex_];
}

void Engine::applyProgram() {
    const MemoryInfo* mem = programMemory();
    if (mem == nullptr) return;
    for (const auto& segment : program_) {
        for (std::size_t i = 0; i < segment.values.size(); i++) {
            state_[mem->offset + segment.address + i] =
                segment.values[i] & mem->mask;
        }
    }
}

void Engine::reset() {
    std::fill(state_.begin(), state_.end(), 0);
    for (auto& temp : temps_) temp = 0;
    execError_.clear();
    applyProgram();
}

bool Engine::getStatus(std::uint32_t bit) const {
    return (state_[kStateStatus] & (1u << bit)) != 0;
}

void Engine::setStatus(std::uint32_t bit, bool value) {
    if (value) {
        state_[kStateStatus] |= (1u << bit);
    } else {
        state_[kStateStatus] &= ~(1u << bit);
    }
}

bool Engine::halted() const {
    return getStatus(0);
}

bool Engine::errored() const {
    return getStatus(1);
}

bool Engine::modelLoaded() const {
    return modelLoaded_;
}

std::uint32_t Engine::pc() const {
    return state_[kStatePc];
}

const Engine::BankInfo* Engine::findBank(const std::string& name) const {
    for (const auto& bank : banks_) {
        if (bank.name == name) return &bank;
    }
    return nullptr;
}

const Engine::MemoryInfo* Engine::findMemory(const std::string& name) const {
    for (const auto& memory : memories_) {
        if (memory.name == name) return &memory;
    }
    return nullptr;
}

int Engine::flagIndex(const std::string& name) const {
    for (std::size_t i = 0; i < model_.flags.size(); i++) {
        if (model_.flags[i] == name) return static_cast<int>(i);
    }
    return -1;
}

void Engine::setFlagIfPresent(const char* name, bool value) {
    const int index = flagIndex(name);
    if (index >= 0) {
        state_[kStateFlagsBase + index] = value ? 1 : 0;
    }
}

bool Engine::resolveIndex(const SrcIndex& index, const Operands& ops,
                          std::uint32_t& out) {
    if (!index.isOperand) {
        out = index.literal;
        return true;
    }
    const std::uint32_t* value = findOperand(ops, index.field);
    if (value == nullptr) {
        execError_ = "unknown operand field \"" + index.field + "\"";
        return false;
    }
    out = *value;
    return true;
}

bool Engine::evalSrc(const Src& src, const Operands& ops, std::uint32_t& out) {
    switch (src.kind) {
        case Src::Kind::Const:
            out = src.value;
            return true;
        case Src::Kind::Reg: {
            const BankInfo* bank = findBank(src.name);
            if (bank == nullptr) {
                execError_ = "unknown register bank \"" + src.name + "\"";
                return false;
            }
            std::uint32_t index = 0;
            if (!resolveIndex(src.index, ops, index)) return false;
            if (index >= bank->count) {
                execError_ = "register index " + std::to_string(index) +
                             " out of range for bank \"" + src.name + "\"";
                return false;
            }
            out = state_[bank->offset + index];
            return true;
        }
        case Src::Kind::Pc:
            out = state_[kStatePc];
            return true;
        case Src::Kind::Temp:
            if (src.value >= kTempCount) {
                execError_ = "temp index " + std::to_string(src.value) +
                             " out of range";
                return false;
            }
            out = temps_[src.value];
            return true;
        case Src::Kind::Operand: {
            const std::uint32_t* value = findOperand(ops, src.name);
            if (value == nullptr) {
                execError_ = "unknown operand field \"" + src.name + "\"";
                return false;
            }
            out = *value;
            return true;
        }
        case Src::Kind::Flag: {
            const int index = flagIndex(src.name);
            if (index < 0) {
                execError_ = "unknown flag \"" + src.name + "\"";
                return false;
            }
            out = state_[kStateFlagsBase + index] != 0 ? 1 : 0;
            return true;
        }
    }
    execError_ = "unreachable src kind";
    return false;
}

bool Engine::writeDst(const Dst& dst, const Operands& ops,
                      std::uint32_t value) {
    switch (dst.kind) {
        case Dst::Kind::Reg: {
            const BankInfo* bank = findBank(dst.bank);
            if (bank == nullptr) {
                execError_ = "unknown register bank \"" + dst.bank + "\"";
                return false;
            }
            std::uint32_t index = 0;
            if (!resolveIndex(dst.index, ops, index)) return false;
            if (index >= bank->count) {
                execError_ = "register index " + std::to_string(index) +
                             " out of range for bank \"" + dst.bank + "\"";
                return false;
            }
            state_[bank->offset + index] = value & bank->mask;
            return true;
        }
        case Dst::Kind::Pc:
            state_[kStatePc] = value & pcMask_;
            return true;
        case Dst::Kind::Temp:
            if (dst.tempIndex >= kTempCount) {
                execError_ = "temp index out of range";
                return false;
            }
            temps_[dst.tempIndex] = value;
            return true;
    }
    execError_ = "unreachable dst kind";
    return false;
}

bool Engine::execOne(const MicroOp& op, const Operands& ops,
                     bool& haltRequested) {
    switch (op.op) {
        case MicroOp::Op::Move: {
            std::uint32_t value = 0;
            if (!evalSrc(op.src, ops, value)) return false;
            return writeDst(op.dst, ops, value);
        }
        case MicroOp::Op::Alu: {
            const bool isBinary = op.fn == "add" || op.fn == "sub" ||
                                  op.fn == "and" || op.fn == "or" ||
                                  op.fn == "xor";
            if (isBinary && !op.hasB) {
                execError_ = "ALU function \"" + op.fn +
                             "\" needs a second input";
                return false;
            }
            std::uint32_t a = 0;
            std::uint32_t b = 0;
            if (!evalSrc(op.a, ops, a)) return false;
            if (op.hasB && !evalSrc(op.b, ops, b)) return false;

            const std::uint32_t mask = maskOf(op.width);
            const std::uint32_t av = a & mask;
            const std::uint32_t bv = b & mask;
            std::uint32_t result = 0;
            bool carry = false;
            bool carryValid = true;

            if (op.fn == "add") {
                const std::uint64_t raw =
                    static_cast<std::uint64_t>(av) + bv;
                result = static_cast<std::uint32_t>(raw & mask);
                carry = raw > mask;
            } else if (op.fn == "sub") {
                // C = no borrow (ARM/6502 convention).
                result = (av - bv) & mask;
                carry = av >= bv;
            } else if (op.fn == "and") {
                result = av & bv & mask;
            } else if (op.fn == "or") {
                result = (av | bv) & mask;
            } else if (op.fn == "xor") {
                result = (av ^ bv) & mask;
            } else if (op.fn == "not") {
                result = ~av & mask;
            } else if (op.fn == "shl") {
                // v1: single-bit shifts; carry = the bit shifted out.
                result = (av << 1) & mask;
                carry = ((av >> (op.width - 1)) & 1u) == 1u;
            } else if (op.fn == "shr") {
                result = av >> 1;
                carry = (av & 1u) == 1u;
            } else {
                execError_ = "unknown ALU function \"" + op.fn + "\"";
                return false;
            }

            if (!writeDst(op.dst, ops, result)) return false;
            if (op.setFlags) {
                setFlagIfPresent("Z", result == 0);
                setFlagIfPresent("N", ((result >> (op.width - 1)) & 1u) == 1u);
                if (carryValid) setFlagIfPresent("C", carry);
            }
            return true;
        }
        case MicroOp::Op::Load: {
            const MemoryInfo* memory = findMemory(op.memory);
            if (memory == nullptr) {
                execError_ = "unknown memory \"" + op.memory + "\"";
                return false;
            }
            std::uint32_t addr = 0;
            if (!evalSrc(op.addr, ops, addr)) return false;
            if (addr >= memory->size) {
                execError_ = "address " + std::to_string(addr) +
                             " out of range for memory \"" + op.memory + "\"";
                return false;
            }
            return writeDst(op.dst, ops, state_[memory->offset + addr]);
        }
        case MicroOp::Op::Store: {
            const MemoryInfo* memory = findMemory(op.memory);
            if (memory == nullptr) {
                execError_ = "unknown memory \"" + op.memory + "\"";
                return false;
            }
            std::uint32_t addr = 0;
            std::uint32_t value = 0;
            if (!evalSrc(op.addr, ops, addr)) return false;
            if (addr >= memory->size) {
                execError_ = "address " + std::to_string(addr) +
                             " out of range for memory \"" + op.memory + "\"";
                return false;
            }
            if (!evalSrc(op.src, ops, value)) return false;
            state_[memory->offset + addr] = value & memory->mask;
            return true;
        }
        case MicroOp::Op::SetFlag: {
            const int index = flagIndex(op.flagName);
            if (index < 0) {
                execError_ = "unknown flag \"" + op.flagName + "\"";
                return false;
            }
            std::uint32_t value = 0;
            if (!evalSrc(op.src, ops, value)) return false;
            state_[kStateFlagsBase + index] = value != 0 ? 1 : 0;
            return true;
        }
        case MicroOp::Op::Jump: {
            std::uint32_t target = 0;
            if (!evalSrc(op.target, ops, target)) return false;
            state_[kStatePc] = target & pcMask_;
            return true;
        }
        case MicroOp::Op::Branch: {
            const int index = flagIndex(op.flagName);
            if (index < 0) {
                execError_ = "unknown flag \"" + op.flagName + "\"";
                return false;
            }
            const bool flag = state_[kStateFlagsBase + index] != 0;
            if (flag == op.ifSet) {
                std::uint32_t target = 0;
                if (!evalSrc(op.target, ops, target)) return false;
                state_[kStatePc] = target & pcMask_;
            }
            return true;
        }
        case MicroOp::Op::Halt:
            haltRequested = true;
            return true;
    }
    execError_ = "unreachable micro-op";
    return false;
}

bool Engine::runSequence(const std::vector<MicroOp>& ops,
                         const Operands& operands) {
    if (halted()) return true;
    for (auto& temp : temps_) temp = 0;
    for (const auto& op : ops) {
        bool haltRequested = false;
        if (!execOne(op, operands, haltRequested)) return false;
        state_[kStateCycleCount] += 1;
        if (haltRequested) {
            setStatus(0, true);
            break;
        }
    }
    return true;
}

bool Engine::stepOne() {
    if (halted() || errored()) return false;
    const MemoryInfo* mem = programMemory();
    if (!isaLoaded_ || mem == nullptr) {
        lastError_ = "load a model, ISA, and program before stepping";
        setStatus(1, true);
        return false;
    }

    // Fetch word 0 and decode the opcode.
    const std::uint32_t pcNow = state_[kStatePc];
    if (pcNow >= mem->size) {
        lastError_ = "fetch address " + std::to_string(pcNow) +
                     " out of range for memory \"" + mem->name + "\"";
        setStatus(1, true);
        return false;
    }
    const std::uint32_t word0 = state_[mem->offset + pcNow];
    const std::uint32_t opcode = (word0 >> isa_.opcodeField.offset) &
                                 maskOf(isa_.opcodeField.width);

    const InstructionDef* def = nullptr;
    for (const auto& instr : isa_.instructions) {
        if (instr.opcode == opcode) {
            def = &instr;
            break;
        }
    }
    if (def == nullptr) {
        lastError_ = "unknown opcode " + std::to_string(opcode) +
                     " at address " + std::to_string(pcNow);
        setStatus(1, true);
        return false;
    }

    // Fetch the remaining words and extract the operand fields.
    if (pcNow + def->words > mem->size) {
        lastError_ = "instruction at address " + std::to_string(pcNow) +
                     " runs past the end of memory";
        setStatus(1, true);
        return false;
    }
    Operands operands;
    operands.reserve(def->operands.size());
    for (const auto& operand : def->operands) {
        const std::uint32_t word =
            state_[mem->offset + pcNow + operand.field.word];
        operands.emplace_back(
            operand.name,
            (word >> operand.field.offset) & maskOf(operand.field.width));
    }

    // Advance the pc past the instruction BEFORE executing (execution-model §5).
    state_[kStatePc] = (pcNow + def->words) & pcMask_;

    if (!runSequence(def->microOps, operands)) {
        lastError_ = def->mnemonic + ": " + execError_;
        setStatus(1, true);
        return false;
    }
    state_[kStateInstructionCount] += 1;
    return true;
}

std::uint32_t Engine::step(std::uint32_t n) {
    std::uint32_t executed = 0;
    for (std::uint32_t i = 0; i < n; i++) {
        if (!stepOne()) break;
        executed++;
    }
    return executed;
}

std::uint32_t Engine::run(std::uint32_t maxSteps) {
    std::uint32_t executed = 0;
    for (std::uint32_t i = 0; i < maxSteps; i++) {
        if (executed > 0 && breakpoints_.count(state_[kStatePc]) > 0) break;
        if (!stepOne()) break;
        executed++;
    }
    return executed;
}

void Engine::setBreakpoint(std::uint32_t address) {
    breakpoints_.insert(address);
}

void Engine::clearBreakpoint(std::uint32_t address) {
    breakpoints_.erase(address);
}

void Engine::clearBreakpoints() {
    breakpoints_.clear();
}

bool Engine::hasBreakpoint(std::uint32_t address) const {
    return breakpoints_.count(address) > 0;
}

// ------------------------------------------------------------ state access

std::string Engine::stateLayout() const {
    nlohmann::json layout;
    layout["pc"] = kStatePc;
    layout["status"] = kStateStatus;
    layout["instructionCount"] = kStateInstructionCount;
    layout["cycleCount"] = kStateCycleCount;
    layout["flags"] = {{"offset", kStateFlagsBase}, {"names", model_.flags}};
    auto banks = nlohmann::json::array();
    for (const auto& bank : banks_) {
        banks.push_back({{"name", bank.name},
                         {"offset", bank.offset},
                         {"count", bank.count},
                         {"width", bank.width}});
    }
    layout["banks"] = banks;
    auto memories = nlohmann::json::array();
    for (const auto& memory : memories_) {
        memories.push_back({{"name", memory.name},
                            {"offset", memory.offset},
                            {"size", memory.size},
                            {"width", memory.width}});
    }
    layout["memories"] = memories;
    layout["total"] = state_.size();
    return layout.dump();
}

std::uintptr_t Engine::stateBufferPtr() const {
    return reinterpret_cast<std::uintptr_t>(state_.data());
}

std::uint32_t Engine::stateBufferLen() const {
    return static_cast<std::uint32_t>(state_.size());
}

// ---------------------------------------------------- conformance surface

std::string Engine::execSequence(const std::string& microOpsJson,
                                 const std::string& operandsJson) {
    std::vector<MicroOp> ops;
    std::string error;
    if (!parseMicroOps(microOpsJson, ops, error)) return error;
    Operands operands;
    if (!parseOperands(operandsJson, operands, error)) return error;
    execError_.clear();
    if (!runSequence(ops, operands)) return execError_;
    return "";
}

}  // namespace webmetal
