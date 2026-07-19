#include "webmetal/ir.h"

#include <nlohmann/json.hpp>

namespace webmetal {
namespace {

using nlohmann::json;

bool getU32(const json& j, const char* key, std::uint32_t& out) {
    if (!j.contains(key)) return false;
    const json& v = j[key];
    if (!v.is_number_unsigned() && !v.is_number_integer()) return false;
    const auto n = v.get<std::int64_t>();
    if (n < 0 || n > 0xFFFFFFFFll) return false;
    out = static_cast<std::uint32_t>(n);
    return true;
}

bool getStr(const json& j, const char* key, std::string& out) {
    if (!j.contains(key) || !j[key].is_string()) return false;
    out = j[key].get<std::string>();
    return true;
}

bool parseBitField(const json& j, BitField& out) {
    return j.is_object() && getU32(j, "word", out.word) &&
           getU32(j, "offset", out.offset) && getU32(j, "width", out.width);
}

bool parseSrcIndex(const json& j, SrcIndex& out) {
    if (!j.is_object()) return false;
    std::string kind;
    if (!getStr(j, "kind", kind)) return false;
    if (kind == "literal") {
        out.isOperand = false;
        return getU32(j, "value", out.literal);
    }
    if (kind == "operand") {
        out.isOperand = true;
        return getStr(j, "field", out.field);
    }
    return false;
}

bool parseSrc(const json& j, Src& out) {
    if (!j.is_object()) return false;
    std::string kind;
    if (!getStr(j, "kind", kind)) return false;
    if (kind == "const") {
        out.kind = Src::Kind::Const;
        return getU32(j, "value", out.value);
    }
    if (kind == "reg") {
        out.kind = Src::Kind::Reg;
        return getStr(j, "bank", out.name) &&
               j.contains("index") && parseSrcIndex(j["index"], out.index);
    }
    if (kind == "pc") {
        out.kind = Src::Kind::Pc;
        return true;
    }
    if (kind == "temp") {
        out.kind = Src::Kind::Temp;
        return getU32(j, "index", out.value);
    }
    if (kind == "operand") {
        out.kind = Src::Kind::Operand;
        return getStr(j, "field", out.name);
    }
    if (kind == "flag") {
        out.kind = Src::Kind::Flag;
        return getStr(j, "name", out.name);
    }
    return false;
}

bool parseDst(const json& j, Dst& out) {
    if (!j.is_object()) return false;
    std::string kind;
    if (!getStr(j, "kind", kind)) return false;
    if (kind == "reg") {
        out.kind = Dst::Kind::Reg;
        return getStr(j, "bank", out.bank) &&
               j.contains("index") && parseSrcIndex(j["index"], out.index);
    }
    if (kind == "pc") {
        out.kind = Dst::Kind::Pc;
        return true;
    }
    if (kind == "temp") {
        out.kind = Dst::Kind::Temp;
        return getU32(j, "index", out.tempIndex);
    }
    return false;
}

bool parseMicroOp(const json& j, MicroOp& out, std::string& error) {
    if (!j.is_object()) {
        error = "micro-op is not an object";
        return false;
    }
    std::string op;
    if (!getStr(j, "op", op)) {
        error = "micro-op has no \"op\"";
        return false;
    }
    const auto bad = [&](const char* what) {
        error = std::string("malformed \"") + op + "\" micro-op (" + what + ")";
        return false;
    };
    if (op == "move") {
        out.op = MicroOp::Op::Move;
        if (!j.contains("dst") || !parseDst(j["dst"], out.dst)) return bad("dst");
        if (!j.contains("src") || !parseSrc(j["src"], out.src)) return bad("src");
        return true;
    }
    if (op == "alu") {
        out.op = MicroOp::Op::Alu;
        if (!getStr(j, "fn", out.fn)) return bad("fn");
        if (!getU32(j, "width", out.width) || out.width < 1 || out.width > 32) {
            return bad("width");
        }
        if (!j.contains("dst") || !parseDst(j["dst"], out.dst)) return bad("dst");
        if (!j.contains("a") || !parseSrc(j["a"], out.a)) return bad("a");
        out.hasB = j.contains("b");
        if (out.hasB && !parseSrc(j["b"], out.b)) return bad("b");
        out.setFlags = j.value("setFlags", false);
        return true;
    }
    if (op == "load") {
        out.op = MicroOp::Op::Load;
        if (!getStr(j, "memory", out.memory)) return bad("memory");
        if (!j.contains("dst") || !parseDst(j["dst"], out.dst)) return bad("dst");
        if (!j.contains("addr") || !parseSrc(j["addr"], out.addr)) return bad("addr");
        return true;
    }
    if (op == "store") {
        out.op = MicroOp::Op::Store;
        if (!getStr(j, "memory", out.memory)) return bad("memory");
        if (!j.contains("addr") || !parseSrc(j["addr"], out.addr)) return bad("addr");
        if (!j.contains("src") || !parseSrc(j["src"], out.src)) return bad("src");
        return true;
    }
    if (op == "setFlag") {
        out.op = MicroOp::Op::SetFlag;
        if (!getStr(j, "name", out.flagName)) return bad("name");
        if (!j.contains("src") || !parseSrc(j["src"], out.src)) return bad("src");
        return true;
    }
    if (op == "jump") {
        out.op = MicroOp::Op::Jump;
        if (!j.contains("target") || !parseSrc(j["target"], out.target)) {
            return bad("target");
        }
        return true;
    }
    if (op == "branch") {
        out.op = MicroOp::Op::Branch;
        if (!getStr(j, "flag", out.flagName)) return bad("flag");
        if (!j.contains("ifSet") || !j["ifSet"].is_boolean()) return bad("ifSet");
        out.ifSet = j["ifSet"].get<bool>();
        if (!j.contains("target") || !parseSrc(j["target"], out.target)) {
            return bad("target");
        }
        return true;
    }
    if (op == "halt") {
        out.op = MicroOp::Op::Halt;
        return true;
    }
    error = "unknown micro-op \"" + op + "\"";
    return false;
}

bool parseMicroOpArray(const json& j, std::vector<MicroOp>& out,
                       std::string& error) {
    if (!j.is_array()) {
        error = "microOps must be an array";
        return false;
    }
    out.clear();
    for (const auto& item : j) {
        MicroOp op;
        if (!parseMicroOp(item, op, error)) return false;
        out.push_back(std::move(op));
    }
    return true;
}

json parseRoot(const std::string& text, std::string& error) {
    json j = json::parse(text, nullptr, /*allow_exceptions=*/false);
    if (j.is_discarded()) {
        error = "not valid JSON";
    }
    return j;
}

}  // namespace

bool parseMachineModel(const std::string& text, MachineModel& out,
                       std::string& error) {
    const json j = parseRoot(text, error);
    if (j.is_discarded()) return false;
    if (!j.is_object() || !j.contains("modelVersion")) {
        error = "model is missing \"modelVersion\"";
        return false;
    }
    out = MachineModel{};
    if (j.contains("banks") && j["banks"].is_array()) {
        for (const auto& b : j["banks"]) {
            BankDecl decl;
            if (!getStr(b, "name", decl.name) || !getU32(b, "width", decl.width) ||
                !getU32(b, "count", decl.count)) {
                error = "malformed bank declaration";
                return false;
            }
            out.banks.push_back(std::move(decl));
        }
    }
    if (j.contains("memories") && j["memories"].is_array()) {
        for (const auto& m : j["memories"]) {
            MemoryDecl decl;
            if (!getStr(m, "name", decl.name) || !getU32(m, "size", decl.size) ||
                !getU32(m, "width", decl.width)) {
                error = "malformed memory declaration";
                return false;
            }
            out.memories.push_back(std::move(decl));
        }
    }
    if (j.contains("flags") && j["flags"].is_array()) {
        for (const auto& f : j["flags"]) {
            if (!f.is_string()) {
                error = "malformed flag name";
                return false;
            }
            out.flags.push_back(f.get<std::string>());
        }
    }
    if (j.contains("pc") && j["pc"].is_object()) {
        if (!getU32(j["pc"], "width", out.pcWidth)) {
            error = "malformed pc declaration";
            return false;
        }
    }
    getStr(j, "programMemory", out.programMemory);
    return true;
}

bool parseIsa(const std::string& text, IsaTables& out, std::string& error) {
    const json j = parseRoot(text, error);
    if (j.is_discarded()) return false;
    if (!j.is_object() || !j.contains("opcodeField") ||
        !j["opcodeField"].is_object()) {
        error = "ISA is missing \"opcodeField\"";
        return false;
    }
    out = IsaTables{};
    out.opcodeField.word = 0;
    if (!getU32(j["opcodeField"], "offset", out.opcodeField.offset) ||
        !getU32(j["opcodeField"], "width", out.opcodeField.width)) {
        error = "malformed opcodeField";
        return false;
    }
    if (!j.contains("instructions") || !j["instructions"].is_array()) {
        error = "ISA is missing \"instructions\"";
        return false;
    }
    for (const auto& i : j["instructions"]) {
        InstructionDef def;
        if (!getStr(i, "mnemonic", def.mnemonic) ||
            !getU32(i, "opcode", def.opcode) || !getU32(i, "words", def.words)) {
            error = "malformed instruction definition";
            return false;
        }
        if (i.contains("operands") && i["operands"].is_array()) {
            for (const auto& o : i["operands"]) {
                OperandDef operand;
                if (!getStr(o, "name", operand.name) || !o.contains("field") ||
                    !parseBitField(o["field"], operand.field)) {
                    error = "malformed operand in \"" + def.mnemonic + "\"";
                    return false;
                }
                def.operands.push_back(std::move(operand));
            }
        }
        if (i.contains("microOps")) {
            if (!parseMicroOpArray(i["microOps"], def.microOps, error)) {
                error = "\"" + def.mnemonic + "\": " + error;
                return false;
            }
        }
        out.instructions.push_back(std::move(def));
    }
    return true;
}

bool parseProgram(const std::string& text, std::vector<ProgramSegment>& out,
                  std::string& error) {
    const json j = parseRoot(text, error);
    if (j.is_discarded()) return false;
    if (!j.is_array()) {
        error = "program must be an array of segments";
        return false;
    }
    out.clear();
    for (const auto& s : j) {
        ProgramSegment segment;
        if (!getU32(s, "address", segment.address) || !s.contains("values") ||
            !s["values"].is_array()) {
            error = "malformed program segment";
            return false;
        }
        for (const auto& v : s["values"]) {
            if (!v.is_number_unsigned() && !v.is_number_integer()) {
                error = "malformed program value";
                return false;
            }
            segment.values.push_back(v.get<std::uint32_t>());
        }
        out.push_back(std::move(segment));
    }
    return true;
}

bool parseMicroOps(const std::string& text, std::vector<MicroOp>& out,
                   std::string& error) {
    const json j = parseRoot(text, error);
    if (j.is_discarded()) return false;
    return parseMicroOpArray(j, out, error);
}

bool parseOperands(const std::string& text,
                   std::vector<std::pair<std::string, std::uint32_t>>& out,
                   std::string& error) {
    const json j = parseRoot(text, error);
    if (j.is_discarded()) return false;
    if (!j.is_object()) {
        error = "operands must be an object";
        return false;
    }
    out.clear();
    for (const auto& [key, value] : j.items()) {
        if (!value.is_number_unsigned() && !value.is_number_integer()) {
            error = "operand \"" + key + "\" is not a number";
            return false;
        }
        out.emplace_back(key, value.get<std::uint32_t>());
    }
    return true;
}

}  // namespace webmetal
