#include <emscripten/bind.h>

#include "webmetal/engine.h"

EMSCRIPTEN_BINDINGS(webmetal_engine) {
    emscripten::class_<webmetal::Engine>("Engine")
        .constructor<>()
        .function("version", &webmetal::Engine::version)
        .function("loadModel", &webmetal::Engine::loadModel)
        .function("loadIsa", &webmetal::Engine::loadIsa)
        .function("loadProgram", &webmetal::Engine::loadProgram)
        .function("lastError", &webmetal::Engine::lastError)
        .function("reset", &webmetal::Engine::reset)
        .function("step", &webmetal::Engine::step)
        .function("run", &webmetal::Engine::run)
        .function("setBreakpoint", &webmetal::Engine::setBreakpoint)
        .function("clearBreakpoint", &webmetal::Engine::clearBreakpoint)
        .function("clearBreakpoints", &webmetal::Engine::clearBreakpoints)
        .function("hasBreakpoint", &webmetal::Engine::hasBreakpoint)
        .function("halted", &webmetal::Engine::halted)
        .function("errored", &webmetal::Engine::errored)
        .function("modelLoaded", &webmetal::Engine::modelLoaded)
        .function("pc", &webmetal::Engine::pc)
        .function("stateLayout", &webmetal::Engine::stateLayout)
        .function("stateBufferPtr", &webmetal::Engine::stateBufferPtr)
        .function("stateBufferLen", &webmetal::Engine::stateBufferLen)
        .function("execSequence", &webmetal::Engine::execSequence);
}
