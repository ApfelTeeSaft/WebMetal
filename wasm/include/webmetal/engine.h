#pragma once

#include <cstdint>
#include <set>
#include <string>
#include <vector>

#include "webmetal/ir.h"

namespace webmetal {

inline constexpr const char* kEngineVersion = "webmetal-engine 0.2.0";
inline constexpr std::uint32_t kTempCount = 4;

// Fixed words at the start of the state buffer.
inline constexpr std::uint32_t kStatePc = 0;
inline constexpr std::uint32_t kStateStatus = 1;  // bit0 halted, bit1 errored
inline constexpr std::uint32_t kStateInstructionCount = 2;
inline constexpr std::uint32_t kStateCycleCount = 3;
inline constexpr std::uint32_t kStateFlagsBase = 4;

class Engine {
  public:
    Engine();

    std::string version() const;

    // ---- loading ----
    bool loadModel(const std::string& modelJson);
    bool loadIsa(const std::string& isaJson);
    // Segments [{address, values[]}]; stored so reset() re-applies them.
    bool loadProgram(const std::string& segmentsJson);
    std::string lastError() const;

    // ---- execution ----
    // Zero state, re-apply the loaded program, clear halt/error + counters.
    void reset();
    // Execute up to n instructions (ignores breakpoints).
    std::uint32_t step(std::uint32_t n);
    // Execute until a breakpoint, halt, error, or maxSteps instructions.
    // Standard continue semantics: a breakpoint on the current pc does not
    // re-trigger before the first instruction executes.
    std::uint32_t run(std::uint32_t maxSteps);

    void setBreakpoint(std::uint32_t address);
    void clearBreakpoint(std::uint32_t address);
    void clearBreakpoints();
    bool hasBreakpoint(std::uint32_t address) const;

    bool halted() const;
    bool errored() const;
    bool modelLoaded() const;
    std::uint32_t pc() const;

    // ---- state access ----
    // JSON describing the buffer layout.
    std::string stateLayout() const;
    std::uintptr_t stateBufferPtr() const;
    std::uint32_t stateBufferLen() const;

    // ---- test/conformance surface ----
    // Execute one bare micro-op sequence with decoded operand values.
    // Returns "" on success, an error message otherwise. Mirrors the TS
    // executeSequence() used by the conformance harness.
    std::string execSequence(const std::string& microOpsJson,
                             const std::string& operandsJson);

  private:
    struct BankInfo {
        std::string name;
        std::uint32_t offset;  // into state buffer
        std::uint32_t count;
        std::uint32_t mask;
        std::uint32_t width;
    };
    struct MemoryInfo {
        std::string name;
        std::uint32_t offset;
        std::uint32_t size;
        std::uint32_t mask;
        std::uint32_t width;
    };

    // Execution helpers; on failure fill execError_ and return false.
    bool evalSrc(const Src& src,
                 const std::vector<std::pair<std::string, std::uint32_t>>& ops,
                 std::uint32_t& out);
    bool writeDst(const Dst& dst,
                  const std::vector<std::pair<std::string, std::uint32_t>>& ops,
                  std::uint32_t value);
    bool resolveIndex(const SrcIndex& index,
                      const std::vector<std::pair<std::string, std::uint32_t>>& ops,
                      std::uint32_t& out);
    bool execOne(const MicroOp& op,
                 const std::vector<std::pair<std::string, std::uint32_t>>& ops,
                 bool& haltRequested);
    bool runSequence(const std::vector<MicroOp>& ops,
                     const std::vector<std::pair<std::string, std::uint32_t>>&
                         operands);
    bool stepOne();

    const BankInfo* findBank(const std::string& name) const;
    const MemoryInfo* findMemory(const std::string& name) const;
    int flagIndex(const std::string& name) const;
    const MemoryInfo* programMemory() const;
    void setFlagIfPresent(const char* name, bool value);
    bool getStatus(std::uint32_t bit) const;
    void setStatus(std::uint32_t bit, bool value);
    void applyProgram();

    MachineModel model_;
    IsaTables isa_;
    bool modelLoaded_ = false;
    bool isaLoaded_ = false;
    std::vector<ProgramSegment> program_;

    std::vector<std::uint32_t> state_;
    std::vector<BankInfo> banks_;
    std::vector<MemoryInfo> memories_;
    // Index into memories_ (not a pointer, so Engine stays safely movable).
    int programMemoryIndex_ = -1;
    std::uint32_t pcMask_ = 0xFFFF;

    std::uint32_t temps_[kTempCount] = {0, 0, 0, 0};
    std::set<std::uint32_t> breakpoints_;
    std::string lastError_;
    std::string execError_;
};

}  // namespace webmetal
